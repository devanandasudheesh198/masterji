"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveMeasurement } from "../actions";
import { GARMENT_NAMES, MEASUREMENT_NAMES, parseTranscript } from "@/lib/parser";
import { nameKey } from "@/lib/format";

type Row = { name: string; value: string };
const FITS = ["Slim fit", "Regular fit", "Loose fit", "Comfort fit"];

/* eslint-disable @typescript-eslint/no-explicit-any */
export function Recorder({ knownNames, presetName }: { knownNames: string[]; presetName: string }) {
  const [step, setStep] = useState<"speak" | "check">("speak");
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceOk, setVoiceOk] = useState(true);
  const [message, setMessage] = useState("");

  const [name, setName] = useState(presetName);
  const [garment, setGarment] = useState("");
  const [fit, setFit] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [saving, startSave] = useTransition();

  const recRef = useRef<any>(null);
  const textRef = useRef("");
  textRef.current = text;

  useEffect(() => {
    const w = window as any;
    if (!(w.SpeechRecognition || w.webkitSpeechRecognition)) setVoiceOk(false);
    return () => recRef.current?.abort?.();
  }, []);

  function startListening() {
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) return setVoiceOk(false);
    setMessage("");
    const rec = new SR();
    rec.lang = "en-IN"; // understands Indian English and most Hinglish words
    rec.continuous = true;
    rec.interimResults = true;
    let finalText = "";
    rec.onresult = (e: any) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript + " ";
        else interim += r[0].transcript;
      }
      setText((finalText + interim).trim());
    };
    rec.onerror = (e: any) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setVoiceOk(false);
        setMessage("The microphone is blocked. Please type below instead, or allow the microphone in your browser.");
      } else if (e.error === "no-speech") {
        setMessage("I did not hear anything. Tap the mic and try again.");
      } else if (e.error !== "aborted") {
        setMessage("Could not hear properly. Try again, or type below.");
      }
    };
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
      if (textRef.current.trim()) toCheck(textRef.current);
    };
    recRef.current = rec;
    setText("");
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }

  function stopListening() {
    recRef.current?.stop();
  }

  function toCheck(source: string) {
    const p = parseTranscript(source);
    setName(presetName || p.customerName);
    setGarment(p.garment);
    setFit(p.fit);
    setRows(p.measurements.map((m) => ({ name: m.name, value: String(m.value) })));
    setError("");
    setStep("check");
  }

  function save() {
    setError("");
    startSave(async () => {
      const res = await saveMeasurement({
        customerName: name,
        garment,
        fit,
        transcript: text,
        measurements: rows.map((r) => ({ name: r.name, value: parseFloat(r.value) })),
      });
      // saveMeasurement redirects on success; we only get here with an error
      if (res?.error) setError(res.error);
    });
  }

  /* ---------------- step 1: speak ---------------- */
  if (step === "speak") {
    return (
      <div className="stack">
        <Link href={presetName ? "/" : "/"} className="back">← Back</Link>
        {presetName ? (
          <h1>For {presetName}</h1>
        ) : (
          <h1>Tap and speak</h1>
        )}
        <p className="muted" style={{ margin: 0 }}>
          {presetName
            ? "Say what you are stitching and the measurements."
            : "Say the name, what you are stitching, and the measurements."}
          <br />
          For example: <b>{presetName ? "shirt, shoulder 16, chest 38, length 28" : "Ramesh, shirt, shoulder 16, chest 38, length 28, slim fit"}</b>
        </p>

        {voiceOk && (
          <div className="mic-wrap">
            <button
              type="button"
              className={`mic ${listening ? "on" : ""}`}
              onClick={listening ? stopListening : startListening}
              aria-label={listening ? "Stop listening" : "Start speaking"}
            >
              🎤
            </button>
            <div className="mic-label">{listening ? "Listening… tap when done" : "Tap to speak"}</div>
          </div>
        )}

        {!voiceOk && !message && (
          <div className="note">Voice does not work in this browser. Please type it below — Chrome on Android works best for voice.</div>
        )}
        {message && <div className="error">{message}</div>}

        {listening && <div className="heard">{text || "…"}</div>}

        {!listening && (
          <>
            <label className="lbl" htmlFor="typed">Or type it here</label>
            <textarea
              id="typed"
              className="textarea"
              placeholder={presetName ? "shirt, shoulder 16, chest 38 …" : "Ramesh, shirt, shoulder 16, chest 38 …"}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="button" className="btn btn-go" disabled={!text.trim()} onClick={() => toCheck(text)}>
              Next →
            </button>
          </>
        )}
      </div>
    );
  }

  /* ---------------- step 2: check ---------------- */
  const existing = name.trim() && knownNames.some((n) => nameKey(n) === nameKey(name));
  const unusedNames = MEASUREMENT_NAMES.filter((n) => !rows.some((r) => r.name === n));

  return (
    <div className="stack">
      <button type="button" className="back" style={{ background: "none", border: 0, font: "inherit", fontWeight: 800, cursor: "pointer", padding: "10px 0" }} onClick={() => setStep("speak")}>
        ← Speak again
      </button>
      <h1>Is this right?</h1>
      <div className="heard small muted">I heard: “{text}”</div>

      <div>
        <label className="lbl" htmlFor="cname">Customer name</label>
        <input
          id="cname"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Write the name"
          readOnly={!!presetName}
          autoCapitalize="words"
        />
        {name.trim() && (
          <span className={`badge ${existing ? "old" : "fresh"}`}>
            {existing ? "✔ Already in your book — this will be added to their page" : "New customer"}
          </span>
        )}
      </div>

      <div>
        <div className="lbl">What is being stitched?</div>
        <div className="chips">
          {GARMENT_NAMES.map((g) => (
            <button key={g} type="button" className={`chip ${garment === g ? "on" : ""}`} onClick={() => setGarment(g)}>
              {g}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="lbl">Fit <span className="muted" style={{ fontWeight: 400 }}>(optional)</span></div>
        <div className="chips">
          {FITS.map((f) => (
            <button key={f} type="button" className={`chip ${fit === f ? "on" : ""}`} onClick={() => setFit(fit === f ? "" : f)}>
              {f.replace(" fit", "")}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="lbl">Measurements (inches)</div>
        {rows.length === 0 && <p className="muted">I did not find any numbers. Add them below.</p>}
        {rows.map((r, i) => (
          <div key={r.name} className="mrow">
            <div className="mname">{r.name}</div>
            <input
              className="input"
              inputMode="decimal"
              value={r.value}
              onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
              aria-label={`${r.name} in inches`}
            />
            <button type="button" className="x" aria-label={`Remove ${r.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
        ))}
        {unusedNames.length > 0 && (
          <>
            <div className="muted small" style={{ margin: "12px 0 6px" }}>Add another:</div>
            <div className="chips">
              {unusedNames.map((n) => (
                <button key={n} type="button" className="chip" onClick={() => setRows([...rows, { name: n, value: "" }])}>
                  + {n}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {error && <div className="error">{error}</div>}

      <button type="button" className="btn btn-go" style={{ minHeight: 84, fontSize: 26 }} onClick={save} disabled={saving}>
        {saving ? "Saving…" : "✔ Save"}
      </button>
    </div>
  );
}
