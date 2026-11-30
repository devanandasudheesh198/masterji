import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Masterji",
  description: "Speak your measurements. Masterji writes them down and never loses them.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <div className="top-inner">
            <Link href="/">📏 Masterji</Link>
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
