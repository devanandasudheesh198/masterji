"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  applyEdit, getSets, listCustomers, markDelivered, pendingOrders, saveDraft, setLanguage, setValue,
  type CustomerDTO, type SetDTO,
} from "./actions";
import { answerOf, classify, isSkip, pickIndex, pickNumber, type Intent } from "@/lib/intent";
import { LANGS, label, packFor, spokenLabel, type Lang, type SetLike } from "@/lib/i18n";
import { parseDay, dayName } from "@/lib/dates";
import { flagUncertain, type Uncertain } from "@/lib/uncertain";
import { rankCustomers } from "@/lib/match";
import { parsePhone } from "@/lib/numbers";
import { KNOWN_WORDS, parseTranscript } from "@/lib/parser";
import { formatDate, formatValue } from "@/lib/format";
import { dayLang, ui, type UI } from "@/lib/ui";
import { Listener, cancelSpeech, speak, type Heard } from "@/lib/voice";

type Mode = "idle" | "command" | "name" | "pick" | "garment" | "measures" | "which" | "phone" | "confirm" | "editConfirm";
type Draft = {
  kind: "dictation" | "edit";
  customer: CustomerDTO | null;
  newName: string;
  phone: string;
  phoneAsked: boolean;
  garment: string;
  fit: string;
  dueOn: string | null;
  items: { name: string; value: number }[];
  uncertain: Uncertain[];
  transcript: string;
};
type Result =
  | { kind: "set"; set: SetDTO; count: number }
  | { kind: "pending"; rows: SetDTO[]; day: string | null };
type Pick = { options: CustomerDTO[]; allowNew: boolean; then: (c: CustomerDTO | "new", name: string) => Promise<void> };

const titleCase = (s: string) => s.replace(/\S+/g, (w) => w[0].toUpperCase() + w.slice(1));
const last4 = (p: string | null) => (p ? ` · …${p.slice(-4)}` : "");

export function VoiceAssistant({
  customer,
  useWispr,
  useClaude,
  language,
  showLangs = false,
}: {
  customer?: CustomerDTO;
  useWispr: boolean;
  useClaude: boolean;
  language: string;
  showLangs?: boolean;
}) {
  const router = useRouter();

  // ---- what the screen shows ----
  const initial = (LANGS.some((x) => x.code === language) ? language : "en") as Lang;
  const [lang, setLang] = useState<Lang>(initial);
  const [active, setActive] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [said, setSaid] = useState("");
  const [heard, setHeard] = useState("");
  const [mode, setModeState] = useState<Mode>("idle");
  const [draftView, setDraftView] = useState<Draft | null>(null);
  const [choices, setChoices] = useState<{ label: string; sub: string }[] | null>(null);
  const [whichOptions, setWhichOptions] = useState<number[] | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [voiceIssue, setVoiceIssue] = useState<"" | "unsupported" | "problem">("");
  const [typed, setTyped] = useState("");
  const issueRef = useRef(false);

  // ---- what the conversation remembers (refs, so long-running steps never see stale values) ----
  const listener = useRef(new Listener());
  const langRef = useRef<Lang>(initial);
  const modeRef = useRef<Mode>("idle");
  const sessionRef = useRef(false);
  const draftRef = useRef<Draft | null>(null);
  const customersRef = useRef<CustomerDTO[]>([]);
  const pickRef = useRef<Pick | null>(null);
  const nameContRef = useRef<((name: string) => Promise<void>) | null>(null);
  const afterWhichRef = useRef<(() => Promise<void>) | null>(null);
  const undoRef = useRef<{ setId: string; name: string; previous: number | null; customerId: string; garment: string } | null>(null);
  const unknownRef = useRef(0);

  const L = () => LANGS.find((l) => l.code === langRef.current)!;
  const P = () => packFor(langRef.current);
  const setMode = (m: Mode) => {
    modeRef.current = m;
    setModeState(m);
  };
  const sync = () => {
    const d = draftRef.current;
    setDraftView(d ? { ...d, items: [...d.items], uncertain: [...d.uncertain] } : null);
  };
  const like = (s: SetDTO | Draft): SetLike => {
    const L2 = (k: string) => spokenLabel(langRef.current, k);
    if ("kind" in s)
      return {
        name: s.customer?.name ?? titleCase(s.newName),
        garment: L2(s.garment),
        items: s.items.map((i) => ({ ...i, name: L2(i.name) })),
        fit: s.fit,
        dueOn: s.dueOn,
      };
    return { name: s.customerName, garment: L2(s.garment), items: s.items.map((i) => ({ ...i, name: L2(i.name) })), fit: s.fit, dueOn: s.dueOn };
  };

  /** Turn what was heard (any language) into plain keywords the rules understand. */
  async function prep(h: Heard): Promise<Heard> {
    if (!useClaude || langRef.current === "en") return h;
    try {
      const res = await fetch("/api/normalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts: [h.text, ...h.alts.slice(0, 2)] }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.texts) && data.texts[0]) {
        return { text: data.texts[0], alts: data.texts.slice(1).filter((t: string) => t && t !== data.texts[0]), confidence: h.confidence };
      }
    } catch {
      /* use the raw text */
    }
    return h;
  }

  async function say(text: string) {
    setSaid(text);
    setSpeaking(true);
    await speak(text, L().tts);
    setSpeaking(false);
  }
  function endTransaction() {
    draftRef.current = null;
    pickRef.current = null;
    nameContRef.current = null;
    afterWhichRef.current = null;
    setChoices(null);
    setWhichOptions(null);
    setMode("idle");
    sessionRef.current = false;
  }

  /* ================= the conversation loop ================= */
  async function runSession() {
    if (sessionRef.current) return;
    sessionRef.current = true;
    setActive(true);
    setHeard("");
    unknownRef.current = 0;
    let silences = 0;
    try {
      customersRef.current = await listCustomers();
      if (modeRef.current === "idle") setMode("command");
      while (sessionRef.current) {
        const m = modeRef.current;
        const dictating = m === "command" || m === "measures";
        setListening(true);
        const h = await listener.current.listen({
          lang: L().stt,
          endMs: dictating ? 2600 : 1600,
          firstMs: issueRef.current || listener.current.blocked ? 60_000 : 10_000, // typing takes longer than speaking
          wispr: useWispr ? { dictionary: [...customersRef.current.map((c) => c.name), ...KNOWN_WORDS], language: langRef.current } : undefined,
        });
        setListening(false);
        setBlocked(listener.current.blocked);
        if (!sessionRef.current) break;
        if (!h || !h.text.trim()) {
          if (listener.current.unsupported) {
            issueRef.current = true;
            setVoiceIssue("unsupported");
            break;
          }
          if (!listener.current.blocked && ["network", "service-not-allowed", "language-not-supported"].includes(listener.current.lastError)) {
            // Chromium browsers without Google's speech service (Arc, Brave, ...) fail like this: same advice as "unsupported"
            issueRef.current = true;
            setVoiceIssue("unsupported");
            break;
          }
          if (!listener.current.blocked && listener.current.lastError === "audio-capture") {
            issueRef.current = true;
            setVoiceIssue("problem");
            break;
          }
          if (listener.current.blocked) {
            await say(P().say.micBlocked);
            break;
          }
          if (++silences >= 2) {
            await say(P().say.silenceStop);
            break;
          }
          await say(P().say.silence); // gentle nudge, never a silent timeout
          continue;
        }
        silences = 0;
        setHeard(h.text);
        await handle(await prep(h));
      }
    } finally {
      sessionRef.current = false;
      setActive(false);
      setListening(false);
      if (modeRef.current !== "idle" && !draftRef.current) setMode("idle");
    }
  }

  function stopSession() {
    sessionRef.current = false;
    listener.current.abort();
    cancelSpeech();
    setSpeaking(false);
    draftRef.current = null;
    setChoices(null);
    setWhichOptions(null);
    setMode("idle");
    sync();
  }

  async function handle(h: Heard) {
    const p = P();
    switch (modeRef.current) {
      case "command":
        return handleCommand(h);
      case "name": {
        const name = parseTranscript(h.text).customerName;
        if (!name) return say(p.say.askName);
        return nameContRef.current?.(name);
      }
      case "pick":
        return handlePick(h);
      case "garment":
      case "measures": {
        const changed = await merge(h);
        if (changed === null) return; // too noisy, already asked to repeat
        if (!changed) return say(modeRef.current === "garment" ? p.say.askGarment : p.say.askMeasures);
        return advance();
      }
      case "which":
        return handleWhich(h);
      case "phone": {
        const d = draftRef.current!;
        if (isSkip(h.text)) {
          d.phone = "";
          return advance();
        }
        const digits = parsePhone(h.text);
        if (digits.length !== 10) return say(p.say.badPhone);
        d.phone = digits;
        return advance();
      }
      case "confirm":
        return handleConfirm(h);
      case "editConfirm":
        return handleEditConfirm(h);
    }
  }

  /* ---------------- commands ---------------- */
  async function handleCommand(h: Heard) {
    const intent = classify(h.text);
    switch (intent.type) {
      case "unknown":
        if (++unknownRef.current >= 2) {
          await say(P().say.unknown);
          return endTransaction();
        }
        return say(P().say.unknown);
      case "dictation":
        return startDictation(h, intent);
      case "retrieve":
        return doRetrieve(intent);
      case "edit":
        return doEdit(h, intent);
      case "pending":
        return doPending(intent);
      case "delivered":
        return doDelivered(intent);
    }
  }

  /** Find who the tailor means. Exact name: go on. Close names: offer up to 3 (plus "new"). */
  async function resolveCustomer(name: string, allowNew: boolean, then: Pick["then"]) {
    const ranked = rankCustomers(name, customersRef.current);
    const exact = ranked.filter((r) => r.exact);
    if (exact.length === 1) return then(exact[0].customer, name);
    if (ranked.length === 0) {
      if (allowNew) return then("new", name);
      await say(P().notFound(name));
      return endTransaction();
    }
    const options = ranked.map((r) => r.customer);
    pickRef.current = { options, allowNew, then };
    setChoices([
      ...options.map((o) => ({ label: o.name, sub: o.phone ? `…${o.phone.slice(-4)}` : "" })),
      ...(allowNew ? [{ label: ui(langRef.current).newCustomer, sub: "" }] : []),
    ]);
    setMode("pick");
    await say(P().pickCustomer(options.map((o) => o.name + (o.phone ? `, ${P().phoneEnding(o.phone.slice(-2))}` : "")), allowNew));
  }

  async function handlePick(h: Heard) {
    const pk = pickRef.current!;
    if (answerOf(h.text) === "cancel") {
      await say(P().say.cancelled);
      return endTransaction();
    }
    const idx = pickIndex(h.text);
    const clear = () => {
      setChoices(null);
      pickRef.current = null;
    };
    if (idx === "new" && pk.allowNew) {
      clear();
      return pk.then("new", parseTranscript(h.text).customerName || "");
    }
    if (typeof idx === "number" && pk.options[idx]) {
      const c = pk.options[idx];
      clear();
      return pk.then(c, c.name);
    }
    const nm = parseTranscript(h.text).customerName;
    if (nm) return resolveCustomer(nm, pk.allowNew, pk.then);
    return say(P().pickCustomer(pk.options.map((o) => o.name), pk.allowNew));
  }

  /* ---------------- dictation: name, garment, numbers -> read back -> save ---------------- */
  async function startDictation(h: Heard, intent: Extract<Intent, { type: "dictation" }>) {
    const main = intent.record;
    const { uncertain, tooNoisy } = flagUncertain(main, h.alts.map(parseTranscript), h.confidence);
    if (tooNoisy) return say(P().say.tooNoisy);
    const d: Draft = {
      kind: "dictation", customer: null, newName: "", phone: "", phoneAsked: false,
      garment: main.garment, fit: main.fit, dueOn: intent.dueOn,
      items: main.measurements, uncertain, transcript: h.text,
    };
    draftRef.current = d;
    setResult(null);
    sync();
    const withCustomer: Pick["then"] = async (c, name) => {
      if (c === "new") d.newName = titleCase(name);
      else d.customer = c;
      sync();
      return advance();
    };
    nameContRef.current = (name) => resolveCustomer(name, true, withCustomer);
    if (main.customerName) return resolveCustomer(main.customerName, true, withCustomer);
    if (customer) return withCustomer(customer, customer.name);
    return advance();
  }

  /** Decide the next thing to ask. The read-back is always the last step, never skipped. */
  async function advance() {
    const d = draftRef.current!;
    const p = P();
    sync();
    if (!d.customer && !d.newName) {
      setMode("name");
      return say(p.say.askName);
    }
    if (!d.garment) {
      setMode("garment");
      return say(p.say.askGarment);
    }
    if (d.items.length === 0) {
      setMode("measures");
      return say(p.say.askMeasures);
    }
    if (d.uncertain.length) return askWhich();
    if (!d.customer && !d.phone && !d.phoneAsked) {
      d.phoneAsked = true;
      setMode("phone");
      return say(p.say.askPhone);
    }
    setMode("confirm");
    setWhichOptions(null);
    return say(p.confirm(like(d), d.phone || undefined));
  }

  async function askWhich() {
    const d = draftRef.current!;
    const u = d.uncertain[0];
    setMode("which");
    setWhichOptions(u.options.length > 1 ? u.options : null);
    const m = label(langRef.current, u.name);
    await say(u.options.length > 1 ? P().askWhich(m, u.options) : P().askAgain(m, u.options[0]));
  }

  async function handleWhich(h: Heard) {
    const d = draftRef.current!;
    const u = d.uncertain[0];
    if (answerOf(h.text) === "cancel") {
      await say(P().say.cancelled);
      return endTransaction();
    }
    const v = pickNumber(h.text, u.options);
    if (v === null) return askWhich();
    const item = d.items.find((i) => i.name === u.name);
    if (item) item.value = v;
    else d.items.push({ name: u.name, value: v });
    d.uncertain.shift();
    setWhichOptions(null);
    sync();
    if (d.uncertain.length) return askWhich();
    return afterWhichRef.current ? afterWhichRef.current() : advance();
  }

  /** Fold what was just said into the draft. Returns null if too noisy, else whether anything changed. */
  async function merge(h: Heard): Promise<boolean | null> {
    const d = draftRef.current!;
    const rec = parseTranscript(h.text);
    const { uncertain, tooNoisy } = flagUncertain(rec, h.alts.map(parseTranscript), h.confidence);
    if (tooNoisy) {
      await say(P().say.tooNoisy);
      return null;
    }
    let changed = false;
    if (rec.garment) (d.garment = rec.garment), (changed = true);
    if (rec.fit) (d.fit = rec.fit), (changed = true);
    const day = parseDay(h.text);
    if (day && rec.measurements.length + (rec.garment ? 1 : 0) > 0) (d.dueOn = day), (changed = true);
    for (const m of rec.measurements) {
      const i = d.items.findIndex((x) => x.name === m.name);
      if (i >= 0) d.items[i].value = m.value;
      else d.items.push({ ...m });
      changed = true;
    }
    d.uncertain = [...d.uncertain.filter((u) => !rec.measurements.some((m) => m.name === u.name)), ...uncertain];
    sync();
    return changed;
  }

  async function handleConfirm(h: Heard) {
    const d = draftRef.current!;
    const p = P();
    const rec = parseTranscript(h.text);
    if (rec.measurements.length || rec.garment || rec.fit) {
      const changed = await merge(h); // a correction: re-read the whole corrected set
      if (changed === null) return;
      return advance();
    }
    const a = answerOf(h.text);
    if (a === "cancel") {
      await say(p.say.cancelled);
      return endTransaction();
    }
    if (a === "no") return say(p.say.whatToChange);
    if (a === "yes") return save(d);
    return say(p.confirm(like(d), d.phone || undefined)); // did not understand: read it again, do not save
  }

  async function save(d: Draft) {
    const res = await saveDraft({
      customerId: d.customer?.id,
      newName: d.newName,
      phone: d.phone,
      garment: d.garment,
      fit: d.fit,
      dueOn: d.dueOn,
      transcript: d.transcript,
      measurements: d.items,
    });
    if (!res.ok) {
      setMode("command");
      return say(P().say.unknown);
    }
    customersRef.current = await listCustomers();
    setResult({ kind: "set", set: res.set, count: 1 });
    setDraftView(null);
    await say(P().saved(like(res.set)));
    endTransaction();
    router.refresh();
  }

  /* ---------------- looking things up ---------------- */
  async function doRetrieve(intent: Extract<Intent, { type: "retrieve" }>) {
    const show: Pick["then"] = async (c) => {
      if (c === "new") return;
      const sets = await getSets(c.id, intent.garment || undefined);
      if (!sets.length) {
        await say(P().noSets(c.name));
        return endTransaction();
      }
      setResult({ kind: "set", set: sets[0], count: sets.length });
      await say(P().retrieved(like(sets[0])));
      endTransaction();
    };
    if (intent.name) return resolveCustomer(intent.name, false, show);
    if (customer) return show(customer, customer.name);
    setMode("name");
    nameContRef.current = (name) => resolveCustomer(name, false, show);
    return say(P().say.askName);
  }

  async function doPending(intent: Extract<Intent, { type: "pending" }>) {
    const rows = await pendingOrders(intent.day ?? undefined);
    setResult({ kind: "pending", rows, day: intent.day });
    await say(rows.length ? P().pendingList(intent.day, rows.map((r) => ({ name: r.customerName, garment: spokenLabel(langRef.current, r.garment), dueOn: r.dueOn }))) : P().pendingNone(intent.day));
    endTransaction();
  }

  async function doDelivered(intent: Extract<Intent, { type: "delivered" }>) {
    const go: Pick["then"] = async (c) => {
      if (c === "new") return;
      const s = await markDelivered(c.id, intent.garment || undefined);
      await say(s ? P().delivered(c.name, spokenLabel(langRef.current, s.garment)) : P().nothingToDeliver(c.name));
      endTransaction();
      router.refresh();
    };
    if (intent.name) return resolveCustomer(intent.name, false, go);
    if (customer) return go(customer, customer.name);
    setMode("name");
    nameContRef.current = (name) => resolveCustomer(name, false, go);
    return say(P().say.askName);
  }

  /* ---------------- "change Anitha's waist to 31" ---------------- */
  async function doEdit(h: Heard, intent: Extract<Intent, { type: "edit" }>) {
    const rec = parseTranscript(h.text);
    const { uncertain, tooNoisy } = flagUncertain(rec, h.alts.map(parseTranscript), h.confidence);
    if (tooNoisy) return say(P().say.tooNoisy);
    const d: Draft = {
      kind: "edit", customer: null, newName: "", phone: "", phoneAsked: true,
      garment: intent.garment, fit: "", dueOn: null,
      items: [{ name: intent.measure, value: intent.value }], uncertain, transcript: h.text,
    };
    draftRef.current = d;
    afterWhichRef.current = performEdit;
    const go: Pick["then"] = async (c) => {
      if (c === "new") return;
      d.customer = c;
      if (d.uncertain.length) return askWhich();
      return performEdit();
    };
    if (intent.name) return resolveCustomer(intent.name, false, go);
    if (customer) return go(customer, customer.name);
    setMode("name");
    nameContRef.current = (name) => resolveCustomer(name, false, go);
    return say(P().say.askName);
  }

  async function performEdit() {
    const d = draftRef.current!;
    const item = d.items[0];
    const res = await applyEdit({ customerId: d.customer!.id, garment: d.garment || undefined, name: item.name, value: item.value });
    if (!res.ok) {
      await say(P().noSets(d.customer!.name));
      return endTransaction();
    }
    undoRef.current = { setId: res.set.id, name: item.name, previous: res.previous, customerId: d.customer!.id, garment: d.garment };
    setResult({ kind: "set", set: res.set, count: 1 });
    afterWhichRef.current = null;
    setMode("editConfirm");
    setWhichOptions(null);
    await say(P().edited(like(res.set)));
    router.refresh();
  }

  async function handleEditConfirm(h: Heard) {
    const u = undoRef.current!;
    const rec = parseTranscript(h.text);
    if (rec.measurements.length) {
      // another correction right away: apply it to the same customer
      const d = draftRef.current!;
      d.items = [rec.measurements[0]];
      return performEdit();
    }
    const a = answerOf(h.text);
    if (a === "yes") {
      await say(P().say.okay);
      return endTransaction();
    }
    if (a === "no" || a === "cancel") {
      const back = await setValue(u.setId, u.name, u.previous);
      setResult({ kind: "set", set: back.set, count: 1 });
      await say(P().reverted(like(back.set)));
      endTransaction();
      router.refresh();
      return;
    }
    const cur = result && result.kind === "set" ? result.set : null;
    if (cur) return say(P().edited(like(cur)));
  }

  /* ================= wiring ================= */
  useEffect(() => {
    listener.current.onBlocked = () => setBlocked(true);

    const toggle = () => (sessionRef.current ? stopSession() : void runSession());
    window.addEventListener("masterji:mic", toggle);
    // no speech recognition in this browser: say so at once instead of waiting in silence
    const w = window as any;
    if (!useWispr && !(w.SpeechRecognition || w.webkitSpeechRecognition)) {
      issueRef.current = true;
      setVoiceIssue("unsupported");
    }
    // Also a hook for demos and tests: window.masterjiHear("Anitha blouse waist 30")
    (window as any).masterjiHear = hear;
    return () => {
      window.removeEventListener("masterji:mic", toggle);
      delete (window as any).masterjiHear;
      sessionRef.current = false;
      listener.current.abort();
      cancelSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Same as if it had been spoken. Used by the type-instead box and by tests. */
  async function hear(text: string, alts: string[] = [], confidence = 0) {
    if (!sessionRef.current) void runSession();
    for (let i = 0; i < 60 && !listener.current.active; i++) await new Promise((r) => setTimeout(r, 50));
    return listener.current.inject(text, alts, confidence);
  }
  const tap = (text: string) => listener.current.inject(text);
  const t = ui(lang);
  const status = speaking ? t.speaking : listening ? t.listening : active ? t.moment : t.tap;

  return (
    <section className="assist">
      {showLangs && (
        <div className="langs" role="group" aria-label="Language">
          {LANGS.map((x) => (
            <button
              key={x.code}
              type="button"
              className={`chip ${lang === x.code ? "on" : ""}`}
              onClick={() => {
                langRef.current = x.code;
                setLang(x.code);
                void setLanguage(x.code); // remembered for this shop
              }}
            >
              {x.label}
            </button>
          ))}
        </div>
      )}

      <div className="mic-wrap">
        <button
          type="button"
          className={`mic ${listening ? "on" : ""} ${speaking ? "talk" : ""}`}
          onClick={() => (active ? stopSession() : void runSession())}
          aria-label={active ? "Stop" : "Start talking"}
        >
          {active && !listening ? "🔊" : "🎤"}
        </button>
        <div className="mic-label">{status}</div>
        {!active && <p className="keyhint">{t.or} <kbd>Space</kbd> {t.twice}</p>}
      </div>

      {blocked && <div className="error">{t.blocked}</div>}
      {voiceIssue && <div className="error">{voiceIssue === "unsupported" ? t.noVoice : t.micProblem}</div>}
      {(voiceIssue || blocked) && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const v = typed.trim();
            if (!v) return;
            setTyped("");
            void hear(v);
          }}
        >
          <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t.typeHere} aria-label={t.typeHere} />
          <button className="btn btn-go" disabled={!typed.trim()}>{t.sendIt}</button>
        </form>
      )}
      {said && <div className="bubble said">🔊 {said}</div>}
      {heard && active && <div className="bubble heard">🎤 {heard}</div>}

      {draftView && draftView.kind === "dictation" && <DraftCard d={draftView} t={t} lang={lang} />}

      {whichOptions && (
        <div className="choices">
          {whichOptions.map((o) => (
            <button key={o} type="button" className="btn" onClick={() => tap(String(o))}>{formatValue(o)}</button>
          ))}
        </div>
      )}
      {choices && (
        <div className="choices">
          {choices.map((c, i) => (
            <button key={i} type="button" className="btn" onClick={() => tap(i < (pickRef.current?.options.length ?? 0) ? String(i + 1) : "new")}>
              {c.label} <span className="muted small">{c.sub}</span>
            </button>
          ))}
        </div>
      )}
      {(mode === "confirm" || mode === "editConfirm") && (
        <div className="yn">
          <button type="button" className="btn btn-go" onClick={() => tap("yes")}>✔ {mode === "confirm" ? t.yesSave : t.yes}</button>
          <button type="button" className="btn btn-danger" onClick={() => tap("no")}>✘ {t.no}</button>
        </div>
      )}

      {result && <ResultView r={result} t={t} lang={lang} />}
    </section>
  );
}

function DraftCard({ d, t, lang }: { d: Draft; t: UI; lang: Lang }) {
  const name = d.customer?.name ?? (d.newName ? `${d.newName} (${t.newTag})` : "…");
  return (
    <article className="set">
      <div className="set-head">
        <span className="set-garment">{name}</span>
        <span className="muted">{d.garment ? label(lang, d.garment) : "…"}{d.dueOn ? ` · ${t.due} ${dayName(d.dueOn, dayLang(lang))}` : ""}</span>
      </div>
      {d.phone && <div className="muted">📞 {d.phone}</div>}
      <div className="grid">
        {d.items.map((i) => {
          const u = d.uncertain.some((x) => x.name === i.name);
          return (
            <div key={i.name} className={`cell ${u ? "unsure" : ""}`}>
              <div className="cell-n">{label(lang, i.name)}{u ? " ⚠" : ""}</div>
              <div className="cell-v">{formatValue(i.value)}</div>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function ResultView({ r, t, lang }: { r: Result; t: UI; lang: Lang }) {
  if (r.kind === "pending") {
    return (
      <article className="set">
        <div className="set-garment">{t.pending}{r.day ? ` · ${dayName(r.day, dayLang(lang))}` : ""}</div>
        {r.rows.length === 0 && <p className="muted">{t.nothingPending}</p>}
        {r.rows.map((s) => (
          <Link key={s.id} href={`/customers/${s.customerId}`} className="row" style={{ marginTop: 10 }}>
            <div className="row-name">{s.customerName}</div>
            <div className="row-meta">{label(lang, s.garment)}{s.dueOn ? ` · ${t.due} ${dayName(s.dueOn, dayLang(lang))}` : ""}</div>
          </Link>
        ))}
      </article>
    );
  }
  const s = r.set;
  return (
    <article className="set">
      <div className="set-head">
        <span className="set-garment">{s.customerName} · {label(lang, s.garment)}</span>
        <span className="muted small">{formatDate(s.createdAt, lang)}</span>
      </div>
      {(s.fit || s.dueOn) && <div className="muted">{[s.fit ? label(lang, s.fit) : "", s.dueOn ? `${t.due} ${dayName(s.dueOn, dayLang(lang))}` : ""].filter(Boolean).join(" · ")}</div>}
      <div className="grid">
        {s.items.map((i) => (
          <div key={i.name} className="cell">
            <div className="cell-n">{label(lang, i.name)}</div>
            <div className="cell-v">{formatValue(i.value)}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12 }}>
        <Link href={`/customers/${s.customerId}`} className="btn btn-small">{t.openPage(s.customerName.split(" ")[0])}</Link>
      </div>
    </article>
  );
}
