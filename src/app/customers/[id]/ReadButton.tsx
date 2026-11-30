"use client";

import { useState } from "react";
import { LANGS, spokenLabel, packFor, type Lang, type SetLike } from "@/lib/i18n";
import { speak } from "@/lib/voice";
import { ui } from "@/lib/ui";

export function ReadButton({ set, language }: { set: SetLike; language: string }) {
  const [busy, setBusy] = useState(false);
  const t = ui(language);
  async function read() {
    const lang = (LANGS.some((x) => x.code === language) ? language : "en") as Lang;
    const l = (k: string) => spokenLabel(lang, k);
    const text = packFor(lang).retrieved({ ...set, garment: l(set.garment), items: set.items.map((i) => ({ ...i, name: l(i.name) })) });
    setBusy(true);
    await speak(text, LANGS.find((x) => x.code === lang)!.tts);
    setBusy(false);
  }
  return (
    <button type="button" className="btn btn-small" onClick={read} disabled={busy}>
      🔊 {busy ? t.reading : t.read}
    </button>
  );
}
