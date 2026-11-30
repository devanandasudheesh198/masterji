import Link from "next/link";
import { Assistant } from "./Assistant";
import { requireProfile } from "@/lib/session";
import { ui } from "@/lib/ui";

export const dynamic = "force-dynamic"; // reads WISPR_API_KEY at request time

// Screen 1 of 3: Record. One big mic.
export default async function Home() {
  const me = await requireProfile();
  return (
    <div className="stack">
      <Assistant showLangs language={me.language} />
      <Link href="/customers" className="btn" style={{ minHeight: 76 }}>👥 {ui(me.language).allCustomers}</Link>
    </div>
  );
}
