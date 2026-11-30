import { db } from "@/lib/db";
import { Recorder } from "./Recorder";

export const dynamic = "force-dynamic";

export default async function NewPage({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const { customer: customerId } = await searchParams;
  const customers = await db.customer.findMany({ select: { id: true, name: true } });
  const preset = customers.find((c) => c.id === customerId)?.name ?? "";
  return <Recorder knownNames={customers.map((c) => c.name)} presetName={preset} />;
}
