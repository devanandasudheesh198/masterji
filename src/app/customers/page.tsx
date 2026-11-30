import Link from "next/link";
import { db } from "@/lib/db";
import { formatDate, formatValue } from "@/lib/format";
import { dayName } from "@/lib/dates";
import { Assistant } from "../Assistant";
import { requireProfile } from "@/lib/session";

export const dynamic = "force-dynamic";

// Screen 2 of 3: Customer list. Tap a customer, or say their name.
export default async function Customers() {
  const me = await requireProfile();
  const customers = await db.customer.findMany({
    where: { profileId: me.id },
    include: {
      sets: { orderBy: { createdAt: "desc" }, include: { items: { orderBy: { position: "asc" } } } },
    },
  });
  const rows = customers
    .map((c) => ({ c, last: c.sets[0], pending: c.sets.filter((s) => !s.delivered && s.dueOn) }))
    .sort((a, b) => (b.last?.createdAt.getTime() ?? 0) - (a.last?.createdAt.getTime() ?? 0));

  return (
    <div className="stack">
      <Link href="/" className="back">← Back</Link>
      <h1 style={{ margin: 0 }}>Customers</h1>
      <Assistant language={me.language} />
      {rows.length === 0 && <p className="empty">No customers yet.<br />Tap the mic and say a name and measurements.</p>}
      <ul className="list" style={{ marginTop: 0 }}>
        {rows.map(({ c, last, pending }) => (
          <li key={c.id}>
            <Link href={`/customers/${c.id}`} className="row">
              <div className="row-name">{c.name}</div>
              <div className="row-meta">
                {c.phone ? `📞 ${c.phone} · ` : ""}
                {last ? `${last.garment} · ${formatDate(last.createdAt)}` : "No measurements yet"}
                {c.sets.length > 1 ? ` · ${c.sets.length} entries` : ""}
              </div>
              {last && <div className="row-nums">{last.items.slice(0, 4).map((i) => `${i.name} ${formatValue(i.value)}`).join(" · ")}</div>}
              {pending.length > 0 && <span className="badge fresh">⏳ Due {dayName(pending[0].dueOn!, "en")}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
