import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { getProfile } from "@/lib/session";
import { signOut } from "./actions";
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
    <html lang={me?.language === "hi" ? "hi" : "en"}>
      <body>
        <header className="top">
          <div className="top-inner">
            <Link href="/">📏 Masterji</Link>
            {me && (
              <form action={signOut} style={{ marginLeft: "auto" }}>
                <button className="chip" style={{ minHeight: 40, fontSize: 16 }} title={`${me.name} · ${me.location}`}>{me.name.split(" ")[0]} · {ui(me.language).signOut}</button>
              </form>
            )}
          </div>
        </header>
        <main>{children}</main>
        <HotkeyListener />
      </body>
    </html>
  );
}
