"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { chunksToWavBase64 } from "./wav";

export type Heard = { text: string; alts: string[]; confidence: number };

/** Say something out loud. Always resolves, even if the browser has no voice. */
export function speak(text: string, lang: string): Promise<void> {
  return new Promise((resolve) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth) return resolve();
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.92;
    const voices = synth.getVoices();
    const v = voices.find((x) => x.lang.replace("_", "-") === lang) ?? voices.find((x) => x.lang.startsWith(lang.slice(0, 2)));
    if (v) u.voice = v;
    const guard = setTimeout(resolve, Math.max(2500, text.length * 120)); // never hang the conversation
    const done = () => {
      clearTimeout(guard);
      resolve();
    };
    u.onend = done;
    u.onerror = done;
    synth.speak(u);
  });
}
export const cancelSpeech = () => typeof window !== "undefined" && window.speechSynthesis?.cancel();

type ListenOpts = {
  lang: string;
  endMs: number; // silence after speech that means "I'm done"
  firstMs: number; // silence before any speech: give up and let the caller ask gently
  wispr?: { dictionary: string[]; language: string };
};

/** One listener, one question at a time. */
export class Listener {
  blocked = false;
  unsupported = false; // this browser has no speech recognition at all
  lastError = ""; // last error from the speech engine (network, audio-capture ...)
  active = false;
  onBlocked: (() => void) | null = null;
  private finish: ((h: Heard | null) => void) | null = null;
  private cleanup: (() => void) | null = null;

  listen(o: ListenOpts): Promise<Heard | null> {
    this.abort();
    this.active = true;
    return new Promise<Heard | null>((resolve) => {
      let done = false;
      const timers: ReturnType<typeof setTimeout>[] = [];
      const end = (h: Heard | null) => {
        if (done) return;
        done = true;
        timers.forEach(clearTimeout);
        this.cleanup?.();
        this.cleanup = null;
        this.finish = null;
        this.active = false;
        resolve(h);
      };
      this.finish = end;
      if (o.wispr) this.wispr(o, end, timers);
      else this.browser(o, end, timers);
    });
  }

  /** Used by on-screen buttons (and tests): act as if this was heard. */
  inject(text: string, alts: string[] = [], confidence = 0): boolean {
    if (!this.finish) return false;
    this.finish({ text, alts, confidence });
    return true;
  }

  abort() {
    this.finish?.(null);
  }

  private browser(o: ListenOpts, end: (h: Heard | null) => void, timers: ReturnType<typeof setTimeout>[]) {
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    // no recognition available (or mic blocked): stay quiet and wait for button taps
    timers.push(setTimeout(() => end(null), o.firstMs));
    if (!SR) this.unsupported = true;
    if (!SR || this.blocked) return;

    const rec = new SR();
    rec.lang = o.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    let latest: Heard | null = null;
    let endTimer: ReturnType<typeof setTimeout> | undefined;

    rec.onresult = (e: any) => {
      const segs: { alts: string[]; conf: number; final: boolean }[] = [];
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        const alts: string[] = [];
        for (let j = 0; j < r.length; j++) alts.push(String(r[j].transcript).trim());
        segs.push({ alts, conf: r[0]?.confidence ?? 0, final: r.isFinal });
      }
      // some Android versions repeat cumulative text; keep only the longest of such a chain
      const kept = segs.filter((s, i) => !(segs[i + 1] && segs[i + 1].alts[0].toLowerCase().startsWith(s.alts[0].toLowerCase())));
      const n = Math.max(...kept.map((s) => s.alts.length));
      const variants = Array.from({ length: n }, (_, j) => kept.map((s) => s.alts[j] ?? s.alts[0]).join(" ").trim());
      const confs = kept.filter((s) => s.final && s.conf > 0).map((s) => s.conf);
      latest = {
        text: variants[0],
        alts: [...new Set(variants.slice(1))].filter((v) => v && v !== variants[0]),
        confidence: confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : 0,
      };
      timers.forEach(clearTimeout);
      clearTimeout(endTimer);
      endTimer = setTimeout(() => end(latest), o.endMs);
    };
    rec.onerror = (e: any) => {
      this.lastError = String(e.error ?? "");
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        this.blocked = true;
        this.onBlocked?.(); // keep waiting: on-screen buttons still work
      }
      else if (e.error === "no-speech") end(null);
    };
    rec.onend = () => {
      if (!this.blocked) end(latest);
    };
    try {
      rec.start();
    } catch {
      /* already started */
    }
    this.cleanup = () => {
      clearTimeout(endTimer);
      rec.onend = rec.onerror = rec.onresult = null;
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
    };
  }

  /** Record, detect the end of speech in an noise-aware way, send to Wispr Flow via our server. */
  private wispr(o: ListenOpts, end: (h: Heard | null) => void, timers: ReturnType<typeof setTimeout>[]) {
    let stopped = false;
    let stream: MediaStream | undefined;
    let ctx: AudioContext | undefined;
    let proc: ScriptProcessorNode | undefined;
    let src: MediaStreamAudioSourceNode | undefined;
    const chunks: Float32Array[] = [];
    const teardown = async () => {
      stopped = true;
      proc?.disconnect();
      src?.disconnect();
      stream?.getTracks().forEach((t) => t.stop());
      await ctx?.close().catch(() => {});
    };
    this.cleanup = () => void teardown();

    const finishWithAudio = async () => {
      const rate = ctx?.sampleRate ?? 48000;
      await teardown();
      if (chunks.length < 6) return end(null);
      try {
        const res = await fetch("/api/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audio: chunksToWavBase64(chunks, rate), dictionary: o.wispr!.dictionary, language: o.wispr!.language }),
        });
        const data = await res.json();
        end(res.ok && data.text ? { text: data.text, alts: [], confidence: 0 } : null);
      } catch {
        end(null);
      }
    };

    navigator.mediaDevices
      .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        ctx = new AudioContext();
        src = ctx.createMediaStreamSource(s);
        proc = ctx.createScriptProcessor(4096, 1, 1);
        let noise = 0.01; // slowly learned background level (machines, traffic)
        let spoke = false;
        let lastLoud = Date.now();
        const started = Date.now();
        proc.onaudioprocess = (e) => {
          const data = new Float32Array(e.inputBuffer.getChannelData(0));
          chunks.push(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
          const rms = Math.sqrt(sum / data.length);
          const loud = rms > Math.max(0.02, noise * 2.5);
          if (!loud) noise = noise * 0.95 + rms * 0.05;
          const now = Date.now();
          if (loud) {
            spoke = true;
            lastLoud = now;
          }
          if (spoke && now - lastLoud > o.endMs && !stopped) void finishWithAudio();
          else if (!spoke && now - started > o.firstMs && !stopped) {
            void teardown().then(() => end(null));
          }
        };
        src.connect(proc);
        proc.connect(ctx.destination);
      })
      .catch(() => {
        this.blocked = true;
      });
    // hard stop so a noisy shop can never record forever
    timers.push(setTimeout(() => !stopped && void finishWithAudio(), 45_000));
  }
}
