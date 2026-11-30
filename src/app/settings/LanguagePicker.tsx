"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setLanguage } from "../actions";
import { LANGS } from "@/lib/i18n";

// Big buttons, one per language. Tapping one saves it and redraws the whole app in that language.
export function LanguagePicker({ current }: { current: string }) {
  const router = useRouter();
  const [chosen, setChosen] = useState(current);
  const [busy, start] = useTransition();
  return (
    <div className="choices" role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          disabled={busy}
          className={`btn ${chosen === l.code ? "btn-go" : ""}`}
          onClick={() =>
            start(async () => {
              setChosen(l.code);
              await setLanguage(l.code);
              document.documentElement.lang = l.code;
              router.refresh();
            })
          }
        >
          {chosen === l.code ? "✔ " : ""}{l.label}
        </button>
      ))}
    </div>
  );
}
