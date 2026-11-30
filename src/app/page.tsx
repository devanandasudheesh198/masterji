import Link from "next/link";
import { db } from "@/lib/db";
import { formatDate, formatValue } from "@/lib/format";
import { CustomerList, type CustomerRow } from "./CustomerList";

export const dynamic = "force-dynamic";

export default async function Home() {
  const customers = await db.customer.findMany({
    include: {
      sets: { orderBy: { createdAt: "desc" }, take: 1, include: { items: { orderBy: { position: "asc" } } } },
      _count: { select: { sets: true } },
    },
  });

  const rows: CustomerRow[] = customers
    .map((c) => {
      const last = c.sets[0];
      return {
        id: c.id,
        name: c.name,
        garment: last?.garment ?? "",
        date: last ? formatDate(last.createdAt) : "",
        when: last ? last.createdAt.getTime() : c.createdAt.getTime(),
        preview: last
          ? last.items.slice(0, 4).map((i) => `${i.name} ${formatValue(i.value)}`).join(" · ")
          : "",
        count: c._count.sets,
      };
    })
    .sort((a, b) => b.when - a.when);

  return (
    <div className="stack">
      <Link href="/new" className="btn btn-mic" style={{ minHeight: 96, fontSize: 28 }}>
        <span style={{ fontSize: 44 }}>🎤</span> Speak a new measurement
      </Link>
      <p className="keyhint">On a computer: press <kbd>Space</kbd> twice to start talking</p>
      <CustomerList rows={rows} />
    </div>
  );
}
