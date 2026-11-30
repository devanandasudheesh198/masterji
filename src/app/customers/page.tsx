import Link from "next/link";
import { db } from "@/lib/db";
import { formatDate, formatValue } from "@/lib/format";
import { dayName } from "@/lib/dates";
import { Assistant } from "../Assistant";
import { requireProfile } from "@/lib/session";
import { ui, dayLang } from "@/lib/ui";
import { label } from "@/lib/i18n";
import type { Lang } from "@/lib/i18n";

export const dynamic = "force-dynamic";

// Screen 2 of 3: Customer list. Tap a customer, or say their name.
export default async function Customers() {
  const me = await requireProfile();
  const t = ui(me.language);
  const L = (k: string) => label(me.language as Lang, k);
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
      <Link href="/" className="back">{t.back}</Link>
      <h1 style={{ margin: 0 }}>{t.customers}</h1>
      <Assistant language={me.language} />
      {rows.length === 0 && <p className="empty">{t.emptyList}</p>}
      <ul className="list" style={{ marginTop: 0 }}>
        {rows.map(({ c, last, pending }) => (
          <li key={c.id}>
            <Link href={`/customers/${c.id}`} className="row">
              <div className="row-name">{c.name}</div>
              <div className="row-meta">
                {c.phone ? `📞 ${c.phone} · ` : ""}
                {last ? `${L(last.garment)} · ${formatDate(last.createdAt, me.language)}` : t.noMeasurements}
                {c.sets.length > 1 ? ` · ${c.sets.length} ${t.entries}` : ""}
              </div>
              {last && <div className="row-nums">{last.items.slice(0, 4).map((i) => `${L(i.name)} ${formatValue(i.value)}`).join(" · ")}</div>}
              {pending.length > 0 && <span className="badge fresh">⏳ {t.due} {dayName(pending[0].dueOn!, dayLang(me.language))}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
