import { db } from "@/lib/db";
import { Recorder } from "./Recorder";

export const dynamic = "force-dynamic";

export default async function NewPage({ searchParams }: { searchParams: Promise<{ customer?: string; listen?: string }> }) {
  const { customer: customerId, listen } = await searchParams;
  const customers = await db.customer.findMany({ select: { id: true, name: true } });
  const preset = customers.find((c) => c.id === customerId)?.name ?? "";
  return (
    <Recorder
      knownNames={customers.map((c) => c.name)}
      presetName={preset}
      autoStart={listen === "1"}
      useWispr={!!process.env.WISPR_API_KEY}
    />
  );
}
