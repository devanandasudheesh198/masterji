"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { nameKey } from "@/lib/format";
import { COOKIE, profileOrThrow } from "@/lib/session";
import { LANGS } from "@/lib/i18n";

export type SetDTO = {
  id: string;
  customerId: string;
  customerName: string;
  phone: string | null;
  garment: string;
  fit: string;
  dueOn: string | null;
  delivered: boolean;
  createdAt: string;
  items: { name: string; value: number }[];
};
export type CustomerDTO = { id: string; name: string; phone: string | null };

const include = { customer: true, items: { orderBy: { position: "asc" as const } } };
type Row = Awaited<ReturnType<typeof db.measurementSet.findFirst<{ include: typeof include }>>>;

function toDTO(s: NonNullable<Row>): SetDTO {
  return {
    id: s.id,
    customerId: s.customerId,
    customerName: s.customer.name,
    phone: s.customer.phone,
    garment: s.garment,
    fit: s.fit,
    dueOn: s.dueOn,
    delivered: s.delivered,
    createdAt: s.createdAt.toISOString(),
    items: s.items.map((i) => ({ name: i.name, value: i.value })),
  };
}

export async function listCustomers(): Promise<CustomerDTO[]> {
  const me = await profileOrThrow();
  return db.customer.findMany({ where: { profileId: me.id }, select: { id: true, name: true, phone: true } });
}

/** Newest first. With a garment, only that garment. */
export async function getSets(customerId: string, garment?: string): Promise<SetDTO[]> {
  const me = await profileOrThrow();
  const rows = await db.measurementSet.findMany({
    where: { customerId, customer: { profileId: me.id }, ...(garment ? { garment } : {}) },
    orderBy: { createdAt: "desc" },
    include,
  });
  return rows.map(toDTO);
}

export type SaveInput = {
  customerId?: string;
  newName?: string;
  phone?: string;
  garment: string;
  fit: string;
  dueOn: string | null;
  transcript: string;
  measurements: { name: string; value: number }[];
};

export async function saveDraft(input: SaveInput): Promise<{ ok: true; set: SetDTO } | { ok: false; error: string }> {
  const me = await profileOrThrow();
  const items = input.measurements.filter((m) => m.name && Number.isFinite(m.value) && m.value > 0 && m.value < 200);
  if (!input.garment) return { ok: false, error: "garment" };
  if (items.length === 0) return { ok: false, error: "measurements" };

  let customerId = input.customerId;
  if (customerId && !(await db.customer.findFirst({ where: { id: customerId, profileId: me.id } }))) {
    return { ok: false, error: "customer" };
  }
  if (!customerId) {
    const name = (input.newName ?? "").trim().replace(/\s+/g, " ");
    if (!name) return { ok: false, error: "name" };
    const c = await db.customer.create({ data: { name, nameKey: nameKey(name), phone: input.phone || null, profileId: me.id } });
    customerId = c.id;
  } else if (input.phone) {
    await db.customer.update({ where: { id: customerId }, data: { phone: input.phone } });
  }
  const set = await db.measurementSet.create({
    data: {
      customerId,
      garment: input.garment,
      fit: input.fit,
      dueOn: input.dueOn,
      transcript: input.transcript.slice(0, 1000),
      items: { create: items.map((m, position) => ({ name: m.name, value: m.value, position })) },
    },
    include,
  });
  revalidatePath("/", "layout");
  return { ok: true, set: toDTO(set) };
}

/**
 * "change Anitha's waist to 31": picks the newest set that has that measurement
 * (restricted to a garment if one was said) and updates it. Returns the previous
 * value so the change can be undone.
 */
export async function applyEdit(input: {
  customerId: string;
  garment?: string;
  name: string;
  value: number;
}): Promise<{ ok: false } | { ok: true; set: SetDTO; previous: number | null }> {
  const me = await profileOrThrow();
  const sets = await db.measurementSet.findMany({
    where: { customerId: input.customerId, customer: { profileId: me.id }, ...(input.garment ? { garment: input.garment } : {}) },
    orderBy: { createdAt: "desc" },
    include,
  });
  if (sets.length === 0) return { ok: false };
  const target = sets.find((s) => s.items.some((i) => i.name === input.name)) ?? sets[0];
  return { ok: true, ...(await setValue(target.id, input.name, input.value)) };
}

/** value null removes the measurement (used by undo when it was newly added). */
export async function setValue(setId: string, name: string, value: number | null) {
  const me = await profileOrThrow();
  if (!(await db.measurementSet.findFirst({ where: { id: setId, customer: { profileId: me.id } } }))) throw new Error("Not found");
  const existing = await db.measurement.findFirst({ where: { setId, name } });
  const previous = existing?.value ?? null;
  if (value === null) {
    if (existing) await db.measurement.delete({ where: { id: existing.id } });
  } else if (existing) {
    await db.measurement.update({ where: { id: existing.id }, data: { value } });
  } else {
    const count = await db.measurement.count({ where: { setId } });
    await db.measurement.create({ data: { setId, name, value, position: count } });
  }
  const set = await db.measurementSet.findUniqueOrThrow({ where: { id: setId }, include });
  revalidatePath("/", "layout");
  return { set: toDTO(set), previous };
}

/** Orders that are due and not yet delivered. With a day, only that day. */
export async function pendingOrders(day?: string): Promise<SetDTO[]> {
  const me = await profileOrThrow();
  const rows = await db.measurementSet.findMany({
    where: { customer: { profileId: me.id }, delivered: false, dueOn: day ? day : { not: null } },
    orderBy: [{ dueOn: "asc" }, { createdAt: "asc" }],
    include,
  });
  return rows.map(toDTO);
}

export async function markDelivered(customerId: string, garment?: string): Promise<SetDTO | null> {
  const me = await profileOrThrow();
  const s = await db.measurementSet.findFirst({
    where: { customerId, customer: { profileId: me.id }, delivered: false, ...(garment ? { garment } : {}) },
    orderBy: [{ dueOn: "asc" }, { createdAt: "desc" }],
  });
  if (!s) return null;
  const done = await db.measurementSet.update({ where: { id: s.id }, data: { delivered: true }, include });
  revalidatePath("/", "layout");
  return toDTO(done);
}

export async function deleteSet(formData: FormData) {
  const id = String(formData.get("id"));
  const customerId = String(formData.get("customerId"));
  const me = await profileOrThrow();
  await db.measurementSet.deleteMany({ where: { id, customerId, customer: { profileId: me.id } } });
  revalidatePath("/", "layout");
  redirect(`/customers/${customerId}`);
}

/* ---------------- sign in ---------------- */

/** Phone number identifies the shop: new number -> new shop, known number -> back in. (No SMS check yet.) */
export async function signIn(input: {
  phone: string;
  name: string;
  location: string;
  lat?: number | null;
  lng?: number | null;
  language: string;
}): Promise<{ error: string } | undefined> {
  const phone = input.phone.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  const name = input.name.trim().replace(/\s+/g, " ");
  const location = input.location.trim();
  if (phone.length !== 10) return { error: "Please write a 10 digit phone number." };
  if (!name) return { error: "Please write your name." };
  if (!location) return { error: "Please write your town or area." };
  const language = LANGS.some((l) => l.code === input.language) ? input.language : "en";

  const me = await db.profile.upsert({
    where: { phone },
    update: { name, location, language, lat: input.lat ?? undefined, lng: input.lng ?? undefined },
    create: { phone, name, location, language, lat: input.lat ?? null, lng: input.lng ?? null },
  });
  (await cookies()).set(COOKIE, me.token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/");
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
  redirect("/welcome");
}

export async function setLanguage(language: string) {
  const me = await profileOrThrow();
  if (!LANGS.some((l) => l.code === language)) return;
  await db.profile.update({ where: { id: me.id }, data: { language } });
  revalidatePath("/", "layout");
}
