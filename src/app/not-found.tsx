import Link from "next/link";
import { getProfile } from "@/lib/session";
import { ui } from "@/lib/ui";

export default async function NotFound() {
  const me = await getProfile();
  const t = ui(me?.language ?? "en");
  return (
    <div className="stack">
      <p className="empty">{t.notFound}</p>
      <Link href="/" className="btn">{t.back}</Link>
    </div>
  );
}
