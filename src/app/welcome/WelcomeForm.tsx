"use client";

import { useState, useTransition } from "react";
import { signIn } from "../actions";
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
      const res = await signIn({ phone, name, location, lat: coords?.lat, lng: coords?.lng, language });
      if (res?.error) setError(res.error); // on success the server redirects
    });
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
        {busy ? "One moment…" : "Start →"}
      </button>
      <p className="muted small">Already signed up? Write the same phone number to get back in.</p>
    </form>
  );
}
