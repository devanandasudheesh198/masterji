"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { cookies } from "next/headers";
import { nameKey } from "@/lib/format";
import { COOKIE, profileOrThrow } from "@/lib/session";
import { LANGS } from "@/lib/i18n";
import { OTP_MAX_ATTEMPTS, OTP_MAX_PER_HOUR, OTP_RESEND_MS, OTP_TTL_MS, codeMatches, hashCode, newCode } from "@/lib/otp";
import { sendCodeBySms, smsMode } from "@/lib/sms";
import { clientIp, limited } from "@/lib/ratelimit";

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

const cleanPhone = (p: string) => p.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
// demo shop: in console mode only (no real SMS), this number always accepts 123456
const DEMO_PHONE = "9000000000";
const DEMO_CODE = "123456";
const IS_PROD = process.env.NODE_ENV === "production";
// ALLOWED_PHONES="9876543210,9123456789": the guest list for a closed demo on a server
// MAX_DEMO_USERS=20: besides the list, the first N different phone numbers that sign in are accepted
const maxDemoUsers = () => Math.max(0, Number(process.env.MAX_DEMO_USERS ?? 0) || 0);
async function demoAllowed(phone: string): Promise<boolean> {
  if (allowedPhones().has(phone)) return true;
  if (await db.profile.findUnique({ where: { phone }, select: { id: true } })) return true; // already signed up
  return (await db.profile.count()) < maxDemoUsers();
}
const allowedPhones = () => new Set((process.env.ALLOWED_PHONES ?? "").split(/[,\s]+/).map(cleanPhone).filter((p) => p.length === 10));

/** Step 1 of sign-in: text a 6 digit code to the phone. */
export async function sendCode(
  rawPhone: string,
): Promise<{ ok: true; mode: string; demoCode?: string } | { ok: false; error: string }> {
  const phone = cleanPhone(rawPhone);
  if (phone.length !== 10) return { ok: false, error: "phone" };
  const mode = smsMode();
  // Closed demo: no SMS provider, so the code is shown on screen. That is only allowed on a
  // server if the owner switched it on AND listed exactly who may sign in.
  if (mode === "console" && IS_PROD) {
    if (process.env.ALLOW_DEMO_LOGIN !== "true" || (allowedPhones().size === 0 && maxDemoUsers() === 0)) {
      return { ok: false, error: "notconfigured" };
    }
    if (!(await demoAllowed(phone))) return { ok: false, error: "notallowed" };
  }
  if (limited(`send:${await clientIp()}`, 10, 10 * 60_000)) return { ok: false, error: "many" };
  if (mode === "console" && !IS_PROD && phone === DEMO_PHONE) return { ok: true, mode, demoCode: DEMO_CODE };

  const now = Date.now();
  const recent = await db.otpCode.findMany({ where: { phone, createdAt: { gt: new Date(now - 3_600_000) } }, orderBy: { createdAt: "desc" } });
  if (recent[0] && now - recent[0].createdAt.getTime() < OTP_RESEND_MS) {
    return { ok: false, error: "wait" };
  }
  if (recent.length >= OTP_MAX_PER_HOUR) return { ok: false, error: "many" };

  const code = newCode();
  if (!(await sendCodeBySms(phone, code))) return { ok: false, error: "send" };
  await db.otpCode.create({ data: { phone, codeHash: hashCode(phone, code), expiresAt: new Date(now + OTP_TTL_MS) } });
  // console mode sends no SMS, so the screen shows the code (demo only)
  return { ok: true, mode, demoCode: mode === "console" ? code : undefined };
}

/** Step 2: the right code signs in. New number = new shop; known number = back in. */
export async function signIn(input: {
  phone: string;
  code: string;
  name: string;
  location: string;
  lat?: number | null;
  lng?: number | null;
  language: string;
}): Promise<{ error: string } | undefined> {
  const phone = cleanPhone(input.phone);
  const name = input.name.trim().replace(/\s+/g, " ");
  const location = input.location.trim();
  if (phone.length !== 10) return { error: "phone" };
  if (!name) return { error: "name" };
  if (!location) return { error: "location" };
  const code = input.code.replace(/\D/g, "");
  if (code.length !== 6) return { error: "code" };
  if (limited(`signin:${await clientIp()}`, 20, 10 * 60_000)) return { error: "many" };

  if (smsMode() === "console" && IS_PROD && !(await demoAllowed(phone))) return { error: "notallowed" };
  if (smsMode() === "console" && !IS_PROD && phone === DEMO_PHONE) {
    if (code !== DEMO_CODE) return { error: "wrong" };
  } else {
    const otp = await db.otpCode.findFirst({ where: { phone, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
    if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) return { error: "expired" };
    if (!codeMatches(phone, code, otp.codeHash)) {
      await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      return { error: "wrong" };
    }
    await db.otpCode.deleteMany({ where: { phone } }); // a code works once
  }
  const language = LANGS.some((l) => l.code === input.language) ? input.language : "en";

  const me = await db.profile.upsert({
    where: { phone },
    update: { name, location, language, lat: input.lat ?? undefined, lng: input.lng ?? undefined },
    create: { phone, name, location, language, lat: input.lat ?? null, lng: input.lng ?? null },
  });
  (await cookies()).set(COOKIE, me.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true", // set on the https site
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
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
