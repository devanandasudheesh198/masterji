/**
 * Rules-based parser: "Ramesh, shirt, shoulder 16, chest 38, slim fit"
 *   -> { customerName: "Ramesh", garment: "Shirt", fit: "Slim fit",
 *        measurements: [{Shoulder 16}, {Chest 38}] }
 *
 * Works on English and Hinglish (kandha, chhaati, kamar, lambai ...).
 * It never throws: whatever it cannot understand is simply left blank and
 * the tailor fixes it on the review screen.
 */

import { normalizeNumbers } from "./numbers";

export type ParsedMeasurement = { name: string; value: number };
export type ParsedRecord = {
  customerName: string;
  garment: string;
  fit: string;
  measurements: ParsedMeasurement[];
};

// canonical label -> words people say (English, Hinglish, Devanagari)
const MEASUREMENT_WORDS: Record<string, string[]> = {
  Shoulder: ["shoulder", "shoulders", "kandha", "kandhe", "kanda", "कंधा", "कंधे"],
  Chest: ["chest", "chhati", "chhaati", "chaati", "chati", "seena", "छाती", "सीना"],
  Waist: ["waist", "kamar", "kamr", "कमर"],
  Length: ["length", "lambai", "lambayi", "lamba", "lengthh", "लंबाई", "लम्बाई"],
  Sleeve: ["sleeve", "sleeves", "baju", "bahi", "baanh", "aasteen", "asteen", "आस्तीन", "बाजू"],
  Hip: ["hip", "hips", "seat", "kulha", "kulhe", "कूल्हा"],
  Neck: ["neck", "gala", "gardan", "collar", "गला", "गर्दन"],
  Thigh: ["thigh", "jangh", "jaangh", "जांघ"],
  Knee: ["knee", "ghutna", "ghutne", "घुटना"],
  Bottom: ["bottom", "mohri", "moharee", "ghera", "मोहरी", "घेरा"],
  Armhole: ["armhole", "armholes"],
  Inseam: ["inseam", "inside"],
  Bust: ["bust", "बस्ट"],
};

const GARMENT_WORDS: Record<string, string[]> = {
  Shirt: ["shirt", "shirts", "kameez", "कमीज़", "कमीज", "शर्ट"],
  Pant: ["pant", "pants", "pent", "trouser", "trousers", "पैंट"],
  Kurta: ["kurta", "kurtaa", "kurti", "kurte", "कुर्ता"],
  Blouse: ["blouse", "blause", "ब्लाउज"],
  Suit: ["suit", "suits"],
  Sherwani: ["sherwani", "shervani"],
  Salwar: ["salwar", "shalwar", "salvar"],
  Pajama: ["pajama", "pyjama", "payjama", "pajamas", "पजामा"],
  Coat: ["coat", "blazer", "jacket"],
  Waistcoat: ["waistcoat", "bandi", "jodhpuri"],
  Lehenga: ["lehenga", "lehnga"],
};

const FIT_WORDS: Record<string, string[]> = {
  "Slim fit": ["slim", "skinny"],
  "Regular fit": ["regular", "normal"],
  "Loose fit": ["loose", "dheela", "dhila", "baggy", "relaxed"],
  "Tight fit": ["tight", "fitting", "kasa"],
  "Comfort fit": ["comfort", "comfortable"],
};

// words that carry no meaning for us
const FILLER = new Set([
  "is", "are", "hai", "hain", "ka", "ki", "ke", "ko", "of", "to", "at", "the", "a", "an",
  "and", "aur", "size", "inch", "inches", "ich", "number", "no", "naap", "nap", "measurement",
  "measurements", "for", "customer", "name", "naam", "liye", "new", "hello", "take", "add",
  "record", "ji", "bhai", "sir", "uncle", "fit", "ek", "wala", "wale", "s", "show", "read",
  "batao", "dikhao", "bolo", "open", "dekho", "please", "mujhe", "what", "whats", "me", "change",
  "update", "set", "badal", "badlo", "make", "pending", "delivered", "my",
]);

function invert(map: Record<string, string[]>): Map<string, string> {
  const m = new Map<string, string>();
  for (const [label, words] of Object.entries(map)) for (const w of words) m.set(w, label);
  return m;
}
const MEASURE = invert(MEASUREMENT_WORDS);
const GARMENT = invert(GARMENT_WORDS);
const FIT = invert(FIT_WORDS);

export const MEASUREMENT_NAMES = Object.keys(MEASUREMENT_WORDS).filter(
  (n) => !["Armhole", "Inseam", "Bust"].includes(n),
);
export const GARMENT_NAMES = Object.keys(GARMENT_WORDS);

function normalise(text: string): string {
  let t = normalizeNumbers(text, (w) => MEASURE.has(w));
  t = t.replace(/½/g, " 1/2").replace(/¼/g, " 1/4").replace(/¾/g, " 3/4");
  t = t.replace(/arm\s+hole/g, "armhole");
  // "16 and a half", "16 1/2", "16 point 5"  ->  16.5
  t = t.replace(/(\d+)\s*(?:and a half|and half|aur aadha|aur aadhe|aur adha|1\/2)/g, "$1.5");
  t = t.replace(/(\d+)\s*(?:and a quarter|aur paun|1\/4)/g, "$1.25");
  t = t.replace(/(\d+)\s*(?:3\/4)/g, "$1.75");
  t = t.replace(/(\d+)\s*(?:point|poin|dot)\s*(\d+)/g, "$1.$2");
  // punctuation -> spaces, but keep the dot inside numbers
  t = t.replace(/[,;:!?।"'()\-–]/g, " ").replace(/(?<!\d)\.|\.(?!\d)/g, " ");
  return t.trim();
}

const isNum = (s: string | undefined): s is string =>
  s !== undefined && /^\d+(\.\d+)?$/.test(s) && Number(s) > 0 && Number(s) < 200;

function titleCase(s: string): string {
  return s.replace(/\S+/g, (w) => w[0].toUpperCase() + w.slice(1));
}

export function parseTranscript(transcript: string): ParsedRecord {
  const tokens = normalise(transcript).split(/\s+/).filter(Boolean);

  // ---- measurements: keyword + number --------------------------------
  // Some people say "chest 38", some "38 chest". Pick whichever style
  // this recording uses most.
  const kwIdx: number[] = [];
  tokens.forEach((t, i) => MEASURE.has(t) && kwIdx.push(i));
  const numberAfter = (i: number): number => {
    for (let j = i + 1; j <= i + 3 && j < tokens.length; j++) {
      if (isNum(tokens[j])) return j;
      if (!FILLER.has(tokens[j])) return -1;
    }
    return -1;
  };
  const numberBefore = (i: number): number => {
    for (let j = i - 1; j >= i - 2 && j >= 0; j--) {
      if (isNum(tokens[j])) return j;
      if (!FILLER.has(tokens[j])) return -1;
    }
    return -1;
  };
  const directAfter = kwIdx.filter((i) => isNum(tokens[i + 1])).length;
  const directBefore = kwIdx.filter((i) => isNum(tokens[i - 1])).length;
  const numberFirst = directBefore > directAfter;

  const used = new Set<number>();
  const found = new Map<string, number>(); // later mention wins (tailor corrected themselves)
  const consumed = new Set<number>(); // keyword + number token positions
  for (const i of kwIdx) {
    const order = numberFirst ? [numberBefore, numberAfter] : [numberAfter, numberBefore];
    for (const find of order) {
      const j = find(i);
      if (j >= 0 && !used.has(j)) {
        used.add(j);
        consumed.add(i);
        consumed.add(j);
        const name = MEASURE.get(tokens[i])!;
        found.delete(name); // so a corrected value moves to the end
        found.set(name, Number(tokens[j]));
        break;
      }
    }
  }
  const measurements = [...found].map(([name, value]) => ({ name, value }));

  // ---- garment & fit ------------------------------------------------
  let garment = "";
  let garmentIdx = -1;
  tokens.forEach((t, i) => {
    if (!garment && GARMENT.has(t)) {
      garment = GARMENT.get(t)!;
      garmentIdx = i;
    }
  });
  let fit = "";
  let fitIdx = -1;
  tokens.forEach((t, i) => {
    if (!fit && FIT.has(t)) {
      fit = FIT.get(t)!;
      fitIdx = i;
    }
  });

  // ---- customer name ------------------------------------------------
  // Everything before the first thing we recognise, minus filler words.
  const firstKnown = tokens.findIndex(
    (t) => GARMENT.has(t) || MEASURE.has(t) || FIT.has(t) || isNum(t),
  );
  const take = (list: string[]) => {
    const words = list.filter((w) => !FILLER.has(w) && !/\d/.test(w));
    return words.slice(0, 3).join(" ");
  };
  let name = take(tokens.slice(0, firstKnown === -1 ? tokens.length : firstKnown));
  if (!name) {
    // "shirt for Ramesh ..." / "shirt Ramesh ke liye"
    const f = tokens.indexOf("for");
    if (f >= 0) {
      const rest: string[] = [];
      for (let k = f + 1; k < tokens.length; k++) {
        if (GARMENT.has(tokens[k]) || MEASURE.has(tokens[k]) || FIT.has(tokens[k]) || isNum(tokens[k])) break;
        rest.push(tokens[k]);
      }
      name = take(rest);
    }
  }
  if (!name && garmentIdx >= 0) {
    // "shirt Ramesh shoulder 16": words after the garment, before the next known word
    const rest: string[] = [];
    for (let k = garmentIdx + 1; k < tokens.length; k++) {
      if (MEASURE.has(tokens[k]) || FIT.has(tokens[k]) || isNum(tokens[k])) break;
      rest.push(tokens[k]);
    }
    name = take(rest);
  }
  void fitIdx;

  return {
    customerName: titleCase(name),
    garment,
    fit,
    measurements,
  };
}

/** Every spelling we understand, for hints to the speech engine. */
export const KNOWN_WORDS = [...MEASURE.keys(), ...GARMENT.keys()].filter((w) => /^[a-z]+$/.test(w));
export const isGarmentWord = (w: string) => GARMENT.has(w);
export const garmentOf = (w: string) => GARMENT.get(w) ?? "";
export const measureOf = (w: string) => MEASURE.get(w) ?? "";
