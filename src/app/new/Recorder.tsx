"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveMeasurement } from "../actions";
import { GARMENT_NAMES, MEASUREMENT_NAMES, parseTranscript } from "@/lib/parser";
import { nameKey } from "@/lib/format";
import { chunksToWavBase64 } from "@/lib/wav";

type Row = { name: string; value: string };
const FITS = ["Slim fit", "Regular fit", "Loose fit", "Comfort fit"];

/* eslint-disable @typescript-eslint/no-explicit-any */
export function Recorder({
  knownNames,
  presetName,
  autoStart,
  useWispr,
}: {
  knownNames: string[];
  presetName: string;
  autoStart: boolean;
  useWispr: boolean;
}) {
  const [step, setStep] = useState<"speak" | "check">("speak");
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [working, setWorking] = useState(false); // sending audio to Wispr Flow
  const [voiceOk, setVoiceOk] = useState(true);
  const [message, setMessage] = useState("");

  const [name, setName] = useState(presetName);
  const [garment, setGarment] = useState("");
  const [fit, setFit] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [saving, startSave] = useTransition();

  const recRef = useRef<any>(null); // browser speech recognition
  const micRef = useRef<{ stop: () => Promise<void> } | null>(null); // Wispr recording
  const textRef = useRef("");
  textRef.current = text;
  const listeningRef = useRef(false);
  const startedRef = useRef(false);

  function setListen(v: boolean) {
    listeningRef.current = v;
    setListening(v);
  }

  function toCheck(source: string) {
    const p = parseTranscript(source);
    setText(source);
    setName(presetName || p.customerName);
    setGarment(p.garment);
    setFit(p.fit);
    setRows(p.measurements.map((m) => ({ name: m.name, value: String(m.value) })));
    setError("");
    setStep("check");
  }

  /* ---- engine 1: Wispr Flow (record here, transcribe on the server) ---- */
  async function startWispr() {
    setMessage("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      const chunks: Float32Array[] = [];
      proc.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      src.connect(proc);
      proc.connect(ctx.destination);
      setText("");
      setListen(true);

      micRef.current = {
        stop: async () => {
          micRef.current = null;
          proc.disconnect();
          src.disconnect();
          stream.getTracks().forEach((t) => t.stop());
          const rate = ctx.sampleRate;
          await ctx.close();
          setListen(false);
          if (chunks.length < 4) return setMessage("I did not hear anything. Tap the mic and try again.");
          setWorking(true);
          try {
            const res = await fetch("/api/transcribe", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                audio: chunksToWavBase64(chunks, rate),
                dictionary: [...knownNames, ...MEASUREMENT_NAMES, ...GARMENT_NAMES],
              }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            if (!data.text) return setMessage("I did not catch that. Tap the mic and try again.");
            toCheck(data.text);
          } catch {
            setMessage("Could not write that down. Tap the mic to try again, or type below.");
          } finally {
            setWorking(false);
          }
        },
      };
    } catch {
      setVoiceOk(false);
      setMessage("The microphone is blocked. Please type below instead, or allow the microphone in your browser.");
    }
  }

  /* ---- engine 2: the browser's own speech recognition ---- */
  function startBrowser() {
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
      setListen(false);
      recRef.current = null;
      if (textRef.current.trim()) toCheck(textRef.current);
    };
    recRef.current = rec;
    setText("");
    try {
      rec.start();
      setListen(true);
    } catch {
      setListen(false);
    }
  }

  function startListening() {
    if (listeningRef.current) return;
    if (useWispr) void startWispr();
    else startBrowser();
  }
  function stopListening() {
    if (micRef.current) void micRef.current.stop();
    else recRef.current?.stop();
  }

  // keep the newest functions reachable from the one-time listeners below
  const api = useRef({ startListening, stopListening });
  api.current = { startListening, stopListening };

  useEffect(() => {
    const w = window as any;
    if (!useWispr && !(w.SpeechRecognition || w.webkitSpeechRecognition)) setVoiceOk(false);

    // Space twice (see HotkeyListener) toggles the mic from here
    const onMic = () => {
      if (listeningRef.current) api.current.stopListening();
      else api.current.startListening();
    };
    window.addEventListener("masterji:mic", onMic);

    // arrived through the hotkey: start talking straight away
    if (autoStart && !startedRef.current) {
      startedRef.current = true;
      api.current.startListening();
    }
    return () => {
      window.removeEventListener("masterji:mic", onMic);
      recRef.current?.abort?.();
      void micRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        <Link href="/" className="back">← Back</Link>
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
              disabled={working}
              aria-label={listening ? "Stop listening" : "Start speaking"}
            >
              🎤
            </button>
            <div className="mic-label">{working ? "Writing it down…" : listening ? "Listening… tap when done" : "Tap to speak"}</div>
            <p className="keyhint">or press <kbd>Space</kbd> twice</p>
          </div>
        )}

        {!voiceOk && !message && (
          <div className="note">Voice does not work in this browser. Please type it below — Chrome on Android works best for voice.</div>
        )}
        {message && <div className="error">{message}</div>}

        {listening && !useWispr && <div className="heard">{text || "…"}</div>}

        {!listening && !working && (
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
