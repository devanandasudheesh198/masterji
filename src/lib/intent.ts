import { normalizeNumbers } from "./numbers";
import { parseDay } from "./dates";
import { isGarmentWord, measureOf, parseTranscript, type ParsedRecord } from "./parser";

export type Intent =
  | { type: "pending"; day: string | null }
  | { type: "edit"; name: string; garment: string; measure: string; value: number }
  | { type: "delivered"; name: string; garment: string }
  | { type: "retrieve"; name: string; garment: string }
  | { type: "dictation"; record: ParsedRecord; dueOn: string | null }
  | { type: "unknown" };

const words = (t: string) => t.toLowerCase().split(/[\s,.;:!?'"।]+/).filter(Boolean);
const has = (t: string, re: RegExp) => re.test(t.toLowerCase());

/** What did the tailor ask for? Used when we are waiting for a fresh command. */
export function classify(text: string, now = new Date()): Intent {
  const rec = parseTranscript(text);
  const pairs = rec.measurements.length;
  const day = parseDay(text, now);

  if (pairs === 0 && has(text, /\b(pending|baaki|baki|due|deadline)\b|बाकी|पेंडिंग/)) return { type: "pending", day };
  if (pairs >= 1 && has(text, /\b(change|update|set|badal|badlo|correct|make)\b|बदल/) && pairs === 1) {
    const m = rec.measurements[0];
    return { type: "edit", name: rec.customerName, garment: rec.garment, measure: m.name, value: m.value };
  }
  if (pairs === 0 && has(text, /\b(delivered|deliver|delivery done|diya)\b|डिलीवर|दे दिया/))
    return { type: "delivered", name: rec.customerName, garment: rec.garment };
  if (pairs >= 1) return { type: "dictation", record: rec, dueOn: day };
  if (rec.customerName || rec.garment) return { type: "retrieve", name: rec.customerName, garment: rec.garment };
  return { type: "unknown" };
}

const YES = new Set(["yes", "yeah", "yep", "yup", "ok", "okay", "correct", "right", "save", "haan", "han", "haa", "ha", "ji", "sahi", "theek", "thik", "karo", "kardo", "हाँ", "हां", "जी", "सही", "ठीक", "सेव", "हा"]);
const NO = new Set(["no", "nope", "nahi", "nahin", "na", "galat", "wrong", "नहीं", "नही", "गलत", "ना"]);
const CANCEL = new Set(["cancel", "stop", "band", "discard", "रद्द", "बंद"]);

export function answerOf(text: string): "yes" | "no" | "cancel" | null {
  const w = words(text);
  if (w.some((x) => CANCEL.has(x))) return "cancel";
  const no = w.some((x) => NO.has(x));
  const yes = w.some((x) => YES.has(x));
  if (no) return "no";
  if (yes) return "yes";
  return null;
}

export function isSkip(text: string): boolean {
  return /\b(skip|no phone|nahi hai|nahin hai|nahi|nahin|chhodo|chodo|don'?t have|none)\b|छोड़ो|नहीं/.test(text.toLowerCase());
}

/** "one", "second", "3", "new customer" -> 0..2 or "new". */
export function pickIndex(text: string): number | "new" | null {
  if (/\b(new|naya|nayi|naye)\b|नया|नई/.test(text.toLowerCase())) return "new";
  const t = normalizeNumbers(text).toLowerCase()
    .replace(/\b(first|pehla|pehli)\b/g, "1")
    .replace(/\b(second|dusra|doosra|dusri)\b/g, "2")
    .replace(/\b(third|teesra|tisra|teesri)\b/g, "3");
  const m = t.match(/\b([1-3])\b/);
  return m ? Number(m[1]) - 1 : null;
}

/** Answer to "waist 30 or 36?": the number said, preferably one of the options. */
export function pickNumber(text: string, options: number[]): number | null {
  const t = text.toLowerCase();
  if (/\b(first|pehla|pehli)\b/.test(t)) return options[0] ?? null;
  if (/\b(second|dusra|doosra|dusri)\b/.test(t)) return options[1] ?? null;
  if (/\b(third|teesra|tisra)\b/.test(t)) return options[2] ?? null;
  const nums = (normalizeNumbers(text).match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0 && n < 200);
  if (nums.length === 0) return null;
  return nums.find((n) => options.includes(n)) ?? nums[0];
}

export { isGarmentWord, measureOf };
