import Link from "next/link";
import { Assistant } from "./Assistant";

export const dynamic = "force-dynamic"; // reads WISPR_API_KEY at request time

// Screen 1 of 3: Record. One big mic.
export default function Home() {
  return (
    <div className="stack">
      <Assistant showLangs />
      <Link href="/customers" className="btn" style={{ minHeight: 76 }}>👥 All customers</Link>
    </div>
  );
}
