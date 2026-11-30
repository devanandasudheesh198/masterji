"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Press Space twice, quickly, anywhere in the app -> start talking.
 * On the record screen it starts/stops the mic. Anywhere else it jumps to the
 * record screen and starts listening (on a customer page it records for them).
 */
export function HotkeyListener() {
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, button, a, [contenteditable='true']")) return;
      const now = Date.now();
      if (now - last > 450) {
        last = now;
        return;
      }
      last = 0;
      e.preventDefault();
      if (path === "/new") {
        window.dispatchEvent(new Event("masterji:mic"));
        return;
      }
      const m = path.match(/^\/customers\/([^/]+)/);
      router.push(m ? `/new?customer=${m[1]}&listen=1` : "/new?listen=1");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [path, router]);

  return null;
}
