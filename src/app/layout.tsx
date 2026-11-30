import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { getProfile } from "@/lib/session";
import { ui } from "@/lib/ui";
import { HotkeyListener } from "./HotkeyListener";

export const metadata: Metadata = {
  title: "Masterji",
  description: "Speak your measurements. Masterji writes them down and never loses them.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getProfile();
  return (
    <html lang={me?.language ?? "en"}>
      <body>
        <header className="top">
          <div className="top-inner">
            <Link href="/">📏 Masterji</Link>
            {me && (
              <Link href="/settings" className="chip" style={{ marginLeft: "auto", minHeight: 44, fontSize: 17, display: "inline-flex", alignItems: "center" }}>
                ⚙️ {ui(me.language).settings}
              </Link>
            )}
          </div>
        </header>
        <main>{children}</main>
        <HotkeyListener />
      </body>
    </html>
  );
}
