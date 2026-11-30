import Link from "next/link";
import { requireProfile } from "@/lib/session";
import { ui } from "@/lib/ui";
import { signOut } from "../actions";
import { LanguagePicker } from "./LanguagePicker";

export const dynamic = "force-dynamic";

// Change language any time. The whole app switches immediately.
export default async function Settings() {
  const me = await requireProfile();
  const t = ui(me.language);
  return (
    <div className="stack">
      <Link href="/" className="back">{t.back}</Link>
      <h1 style={{ margin: 0 }}>⚙️ {t.settings}</h1>

      <section>
        <div className="lbl">🌐 {t.chooseLanguage}</div>
        <LanguagePicker current={me.language} />
      </section>

      <section>
        <div className="lbl">🏪 {t.yourShop}</div>
        <div className="set" style={{ marginTop: 0 }}>
          <div className="set-garment">{me.name}</div>
          {me.phone && <div className="muted" style={{ fontSize: 22 }}>📞 {me.phone}</div>}
          {me.email && <div className="muted" style={{ fontSize: 22 }}>✉️ {me.email}</div>}
          {me.location && <div className="muted" style={{ fontSize: 22 }}>📍 {me.location}</div>}
        </div>
      </section>

      <form action={signOut}>
        <button className="btn btn-danger">{t.signOut}</button>
      </form>
    </div>
  );
}
