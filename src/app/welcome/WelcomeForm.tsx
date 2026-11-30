"use client";

import { useEffect, useState, useTransition } from "react";
import { sendCode, signIn } from "../actions";
import { LANGS } from "@/lib/i18n";
import { ui } from "@/lib/ui";

export function WelcomeForm({ google, initialError }: { google: boolean; initialError: string }) {
  const [language, setLanguage] = useState("en");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsMsg, setGpsMsg] = useState("");
  const [errorKey, setErrorKey] = useState(initialError);
  const [notice, setNotice] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [step, setStep] = useState<"details" | "code">("details");
  const [code, setCode] = useState("");
  const [busy, start] = useTransition();
  const t = ui(language);

  useEffect(() => {
    const guess = LANGS.find((l) => navigator.language.toLowerCase().startsWith(l.code));
    if (guess) setLanguage(guess.code);
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const errText = !errorKey ? "" : errorKey === "googleFail" ? t.googleFail : (t.err[errorKey] ?? ui("en").err[errorKey] ?? errorKey);

  function useMyLocation() {
    if (!navigator.geolocation) return setGpsMsg(t.noGps);
    setGpsMsg(t.finding);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGpsMsg(t.locSaved);
      },
      () => setGpsMsg(t.locFail),
      { timeout: 8000 },
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrorKey("");
    setNotice("");
    start(async () => {
      if (step === "details") {
        if (phone.replace(/\D/g, "").length < 10) return setErrorKey("phone");
        if (!name.trim()) return setErrorKey("name");
        if (!location.trim()) return setErrorKey("location");
        const r = await sendCode(phone);
        if (!r.ok) return setErrorKey(r.error);
        setDemoCode(r.demoCode ?? "");
        return setStep("code");
      }
      const res = await signIn({ phone, code, name, location, lat: coords?.lat, lng: coords?.lng, language });
      if (res?.error) setErrorKey(res.error); // on success the server redirects
    });
  }

  function resend() {
    setErrorKey("");
    start(async () => {
      const r = await sendCode(phone);
      if (r.ok) {
        setDemoCode(r.demoCode ?? "");
        setNotice(t.resent);
      } else setErrorKey(r.error);
    });
  }

  const langChips = (
    <div>
      <div className="lbl">{language === "en" ? t.language : `${t.language}`}</div>
      <div className="chips" role="group" aria-label="Language">
        {LANGS.map((l) => (
          <button key={l.code} type="button" className={`chip ${language === l.code ? "on" : ""}`} onClick={() => setLanguage(l.code)}>
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );

  if (step === "code") {
    return (
      <form onSubmit={submit} className="stack">
        <h2>{t.codeSentTo(phone)}</h2>
        {demoCode && <div className="note"><b>{t.demoNote(demoCode)}</b></div>}
        <div>
          <label className="lbl" htmlFor="code">🔑 {t.codeLabel}</label>
          <input id="code" className="input" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
            style={{ letterSpacing: 8, textAlign: "center", fontSize: 32 }} value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        {errText && <div className="error">{errText}</div>}
        {notice && <div className="note">{notice}</div>}
        <button className="btn btn-go" style={{ minHeight: 84, fontSize: 26 }} disabled={busy}>{busy ? t.oneMoment : t.start}</button>
        <button type="button" className="btn btn-small" onClick={resend} disabled={busy}>{t.resend}</button>
        <button type="button" className="btn btn-small" onClick={() => { setStep("details"); setCode(""); setErrorKey(""); setNotice(""); }}>{t.changePhone}</button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="stack">
      <h1 style={{ marginBottom: 0 }}>{t.welcomeTitle}</h1>
      <p className="muted" style={{ margin: 0 }}>{t.welcomeSub}</p>
      {langChips}
      <div>
        <label className="lbl" htmlFor="phone">📞 {t.phone}</label>
        <input id="phone" className="input" type="tel" inputMode="numeric" autoComplete="tel" placeholder={t.phonePh}
          value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div>
        <label className="lbl" htmlFor="name">🙂 {t.yourName}</label>
        <input id="name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="lbl" htmlFor="loc">📍 {t.town}</label>
        <input id="loc" className="input" autoComplete="address-level2" value={location} onChange={(e) => setLocation(e.target.value)} />
        <button type="button" className="btn btn-small" style={{ marginTop: 10 }} onClick={useMyLocation}>📍 {t.useLoc}</button>
        {gpsMsg && <p className="muted small" style={{ margin: "8px 0 0" }}>{gpsMsg}</p>}
      </div>
      {errText && <div className="error">{errText}</div>}
      <button className="btn btn-go" style={{ minHeight: 84, fontSize: 26 }} disabled={busy}>{busy ? t.oneMoment : t.sendCode}</button>
      {google && (
        <>
          <div className="muted" style={{ textAlign: "center" }}>— {t.orSignIn} —</div>
          <a className="btn" href={`/api/auth/google?lang=${language}`}>🔑 {t.googleBtn}</a>
        </>
      )}
      <p className="muted small">{t.welcomeNote}</p>
    </form>
  );
}
