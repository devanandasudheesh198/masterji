import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDate, formatValue } from "@/lib/format";
import { DeleteButton } from "./DeleteButton";

export const dynamic = "force-dynamic";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customer = await db.customer.findUnique({
    where: { id },
    include: {
      sets: { orderBy: { createdAt: "desc" }, include: { items: { orderBy: { position: "asc" } } } },
    },
  });
  if (!customer) notFound();

  // the newest page for each garment gets a "Latest" sticker
  const latestIds = new Set<string>();
  const seen = new Set<string>();
  for (const s of customer.sets) {
    if (!seen.has(s.garment)) {
      seen.add(s.garment);
      latestIds.add(s.id);
    }
  }

  return (
    <div>
      <Link href="/" className="back">← All customers</Link>
      <h1>{customer.name}</h1>
      <Link href={`/new?customer=${customer.id}`} className="btn btn-mic">
        <span style={{ fontSize: 34 }}>🎤</span> Add measurements for {customer.name.split(" ")[0]}
      </Link>

      {customer.sets.length === 0 && <p className="empty">Nothing written yet.</p>}

      {customer.sets.map((s) => (
        <article key={s.id} className="set">
          <div className="set-head">
            <div>
              <span className="set-garment">{s.garment}</span>
              {latestIds.has(s.id) && <span className="tag">Latest</span>}
            </div>
            <div className="muted small">{formatDate(s.createdAt)}</div>
          </div>
          {s.fit && <div className="muted">{s.fit}</div>}
          <div className="grid">
            {s.items.map((i) => (
              <div key={i.id} className="cell">
                <div className="cell-n">{i.name}</div>
                <div className="cell-v">{formatValue(i.value)}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 14 }}>
            <DeleteButton id={s.id} customerId={customer.id} />
          </div>
        </article>
      ))}
      <p className="muted small" style={{ marginTop: 20 }}>All measurements are in inches.</p>
    </div>
  );
}
