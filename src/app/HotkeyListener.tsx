"use client";

import { useEffect } from "react";

/** Press Space twice, quickly, on any screen: start (or stop) the voice assistant. */
export function HotkeyListener() {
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
      window.dispatchEvent(new Event("masterji:mic"));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
