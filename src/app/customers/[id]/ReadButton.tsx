"use client";

import { useState } from "react";
import { LANGS, label, packFor, type Lang, type SetLike } from "@/lib/i18n";
import { speak } from "@/lib/voice";

export function ReadButton({ set }: { set: SetLike }) {
  const [busy, setBusy] = useState(false);
  async function read() {
    let lang: Lang = "en";
    try {
      const s = localStorage.getItem("masterji.lang") as Lang | null;
      if (s && LANGS.some((l) => l.code === s)) lang = s;
      else if (navigator.language.startsWith("hi")) lang = "hi";
    } catch {
      /* ignore */
    }
    const l = (k: string) => label(lang, k);
    const text = packFor(lang).retrieved({ ...set, garment: l(set.garment), items: set.items.map((i) => ({ ...i, name: l(i.name) })) });
    setBusy(true);
    await speak(text, LANGS.find((x) => x.code === lang)!.tts);
    setBusy(false);
  }
  return (
    <button type="button" className="btn btn-small" onClick={read} disabled={busy}>
      🔊 {busy ? "Reading…" : "Read to me"}
    </button>
  );
}
