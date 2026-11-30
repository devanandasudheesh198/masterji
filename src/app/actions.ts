"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { nameKey } from "@/lib/format";

export type SaveInput = {
  customerName: string;
  garment: string;
  fit: string;
  transcript: string;
  measurements: { name: string; value: number }[];
};

export async function saveMeasurement(input: SaveInput): Promise<{ error: string }> {
  const name = input.customerName.trim().replace(/\s+/g, " ");
  const garment = input.garment.trim();
  const items = input.measurements.filter(
    (m) => m.name.trim() && Number.isFinite(m.value) && m.value > 0 && m.value < 200,
  );
  if (!name) return { error: "Please write the customer's name." };
  if (!garment) return { error: "Please choose what is being stitched (shirt, pant ...)." };
  if (items.length === 0) return { error: "Please add at least one measurement." };

  const key = nameKey(name);
  const customer = await db.customer.upsert({
    where: { nameKey: key },
    update: {},
    create: { name, nameKey: key },
  });
  await db.measurementSet.create({
    data: {
      customerId: customer.id,
      garment,
      fit: input.fit.trim(),
      transcript: input.transcript.slice(0, 1000),
      items: { create: items.map((m, position) => ({ name: m.name, value: m.value, position })) },
    },
  });
  revalidatePath("/");
  redirect(`/customers/${customer.id}`);
}

export async function deleteSet(formData: FormData) {
  const id = String(formData.get("id"));
  const customerId = String(formData.get("customerId"));
  await db.measurementSet.deleteMany({ where: { id, customerId } });
  revalidatePath("/");
  redirect(`/customers/${customerId}`);
}
