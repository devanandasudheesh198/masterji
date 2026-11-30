"use client";

import { useState, useTransition } from "react";
import { sendCode, signIn } from "../actions";
import { LANGS } from "@/lib/i18n";

export function WelcomeForm() {
  const [language, setLanguage] = useState(
    typeof navigator !== "undefined" && navigator.language.startsWith("hi") ? "hi" : "en",
  );
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsMsg, setGpsMsg] = useState("");
  const [error, setError] = useState("");
  const [step, setStep] = useState<"details" | "code">("details");
  const [code, setCode] = useState("");
  const [busy, start] = useTransition();

  function useMyLocation() {
    setGpsMsg("Finding you…");
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        setCoords({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGpsMsg("📍 Location saved. Please also write your town.");
      },
      () => setGpsMsg("Could not get your location. Please write your town."),
      { timeout: 8000 },
    );
    if (!navigator.geolocation) setGpsMsg("This phone cannot share location. Please write your town.");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      if (step === "details") {
        if (phone.replace(/\D/g, "").length < 10) return setError("Please write a 10 digit phone number.");
        if (!name.trim()) return setError("Please write your name.");
        if (!location.trim()) return setError("Please write your town or area.");
        const r = await sendCode(phone);
        if (!r.ok) return setError(r.error);
        return setStep("code");
      }
      const res = await signIn({ phone, code, name, location, lat: coords?.lat, lng: coords?.lng, language });
      if (res?.error) setError(res.error); // on success the server redirects
    });
  }

  function resend() {
    setError("");
    start(async () => {
      const r = await sendCode(phone);
      setError(r.ok ? "A new code was sent." : r.error);
    });
  }

  if (step === "code") {
    return (
      <form onSubmit={submit} className="stack">
        <h2>We sent a code to {phone}</h2>
        <div>
          <label className="lbl" htmlFor="code">🔑 6 digit code from the SMS</label>
          <input id="code" className="input" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
            style={{ letterSpacing: 8, textAlign: "center", fontSize: 32 }} value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        {error && <div className="error">{error}</div>}
        <button className="btn btn-go" style={{ minHeight: 84, fontSize: 26 }} disabled={busy}>{busy ? "One moment…" : "Start →"}</button>
        <button type="button" className="btn btn-small" onClick={resend} disabled={busy}>Send the code again</button>
        <button type="button" className="btn btn-small" onClick={() => { setStep("details"); setCode(""); setError(""); }}>← Change phone number</button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="stack">
      <div>
        <div className="lbl">Language · भाषा</div>
        <div className="chips" role="group" aria-label="Language">
          {LANGS.map((l) => (
            <button key={l.code} type="button" className={`chip ${language === l.code ? "on" : ""}`} onClick={() => setLanguage(l.code)}>
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="lbl" htmlFor="phone">📞 Phone number</label>
        <input id="phone" className="input" type="tel" inputMode="numeric" autoComplete="tel" placeholder="10 digit number"
          value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div>
        <label className="lbl" htmlFor="name">🙂 Your name</label>
        <input id="name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="lbl" htmlFor="loc">📍 Town or area</label>
        <input id="loc" className="input" autoComplete="address-level2" value={location} onChange={(e) => setLocation(e.target.value)} />
        <button type="button" className="btn btn-small" style={{ marginTop: 10 }} onClick={useMyLocation}>📍 Use my location</button>
        {gpsMsg && <p className="muted small" style={{ margin: "8px 0 0" }}>{gpsMsg}</p>}
      </div>

      {error && <div className="error">{error}</div>}
      <button className="btn btn-go" style={{ minHeight: 84, fontSize: 26 }} disabled={busy}>
        {busy ? "One moment…" : "Send me a code →"}
      </button>
      <p className="muted small">We will text you a code to check this number. Already signed up? Use the same number to get back in.</p>
    </form>
  );
}
