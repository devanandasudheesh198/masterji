import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDate, formatValue } from "@/lib/format";
import { dayName } from "@/lib/dates";
import { Assistant } from "../../Assistant";
import { requireProfile } from "@/lib/session";
import { ui, dayLang } from "@/lib/ui";
import { label } from "@/lib/i18n";
import type { Lang } from "@/lib/i18n";
import { DeleteButton } from "./DeleteButton";
import { ReadButton } from "./ReadButton";

export const dynamic = "force-dynamic";

// Screen 3 of 3: Customer card. Every past measurement set, by date and garment.
export default async function CustomerCard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireProfile();
  const customer = await db.customer.findFirst({
    where: { id, profileId: me.id },
    include: { sets: { orderBy: { createdAt: "desc" }, include: { items: { orderBy: { position: "asc" } } } } },
  });
  if (!customer) notFound();
  const t = ui(me.language);
  const L = (k: string) => label(me.language as Lang, k);

  const latest = new Set<string>();
  const seen = new Set<string>();
  for (const s of customer.sets) if (!seen.has(s.garment)) (seen.add(s.garment), latest.add(s.id));

  return (
    <div className="stack">
      <Link href="/customers" className="back">{t.backCustomers}</Link>
      <div>
        <h1 style={{ margin: 0 }}>{customer.name}</h1>
        {customer.phone && <a href={`tel:${customer.phone}`} className="muted" style={{ fontSize: 22 }}>📞 {customer.phone}</a>}
      </div>
      <Assistant language={me.language} customer={{ id: customer.id, name: customer.name, phone: customer.phone }} />

      {customer.sets.length === 0 && <p className="empty">{t.nothingWritten}</p>}
      {customer.sets.map((s) => (
        <article key={s.id} className="set" style={{ marginTop: 0 }}>
          <div className="set-head">
            <div>
              <span className="set-garment">{L(s.garment)}</span>
              {latest.has(s.id) && <span className="tag">{t.latest}</span>}
            </div>
            <div className="muted small">{formatDate(s.createdAt, me.language)}</div>
          </div>
          <div className="muted">
            {[s.fit ? L(s.fit) : "", s.dueOn ? (s.delivered ? t.delivered : `⏳ ${t.due} ${dayName(s.dueOn, dayLang(me.language))}`) : ""].filter(Boolean).join(" · ")}
          </div>
          <div className="grid">
            {s.items.map((i) => (
              <div key={i.id} className="cell">
                <div className="cell-n">{L(i.name)}</div>
                <div className="cell-v">{formatValue(i.value)}</div>
              </div>
            ))}
          </div>
          <div className="chips" style={{ marginTop: 14 }}>
            <ReadButton
              language={me.language}
              set={{
                name: customer.name,
                garment: s.garment,
                items: s.items.map((i) => ({ name: i.name, value: i.value })),
                fit: s.fit,
                dueOn: s.dueOn,
              }}
            />
            <DeleteButton id={s.id} customerId={customer.id} language={me.language} />
          </div>
        </article>
      ))}
      <p className="muted small">{t.inches}</p>
    </div>
  );
}
