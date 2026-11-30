/**
 * Turns spoken numbers into digits so the parser only ever sees "32".
 *  - native digits (०-९, ௦-௯, ౦-౯ ...) -> 0-9
 *  - English words: "thirty two", "thirty-two", "sixteen"
 *  - Hindi/Marathi words (romanised): "battis", "solah", "chhattis" ...
 *  - Hindi fractions: "saade solah" 16.5, "sawa solah" 16.25, "paune satrah" 16.75
 * Only English and Hindi/Marathi words are covered. Other languages work when the
 * speech engine writes digits (it usually does for numbers).
 */

const DIGIT_BLOCKS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66];

export function asciiDigits(s: string): string {
  return s.replace(/\p{Nd}/gu, (ch) => {
    const c = ch.codePointAt(0)!;
    for (const b of DIGIT_BLOCKS) if (c >= b && c <= b + 9) return String(c - b);
    return ch;
  });
}

const EN_UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const EN_TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60 };

// value -> spellings (romanised Hindi/Marathi). "ek" and "do" are only
// converted next to a measurement word, because "likh do" means "write it".
const HI: [number, string][] = [
  [1, "ek"], [2, "do"], [3, "teen"], [4, "char chaar"], [5, "paanch panch"], [6, "chhe chhah chah che"],
  [7, "saat"], [8, "aath ath"], [9, "nau"], [10, "das"], [11, "gyarah gyaarah"], [12, "barah baarah"],
  [13, "terah"], [14, "chaudah chaudaha"], [15, "pandrah pandraah"], [16, "solah sola"], [17, "satrah satra"],
  [18, "atharah athaarah atthara"], [19, "unnis unnees unees"], [20, "bees"], [21, "ikkis ikkees"],
  [22, "baais bais"], [23, "teis teyis"], [24, "chaubis chaubees"], [25, "pachchis pachis pacchis"],
  [26, "chhabbis chabbis"], [27, "sattais sattaees"], [28, "atthais atthaees"], [29, "unatis unatees untees"],
  [30, "tees"], [31, "ikatis iktis ikattis"], [32, "battis battees batees"], [33, "taintis tentis"],
  [34, "chauntis chautis"], [35, "paintis paintees"], [36, "chhattis chhatis chattis"], [37, "saintis saitis"],
  [38, "adtis artis adatis"], [39, "untalis"], [40, "chalis"], [41, "iktalis ikatalis"],
  [42, "bayalis byalis bayalees"], [43, "tetalis taintalis"], [44, "chauvalis chavalis chaualis"],
  [45, "paintalis paitalis"], [46, "chiyalis chhiyalis chhayalis"], [47, "saintalis saitalis"],
  [48, "adtalis artalis"], [49, "unchas unanchas"], [50, "pachas pachaas"], [51, "ikyavan ikkyavan"],
  [52, "bavan baavan"], [53, "tirpan trepan"], [54, "chauvan"], [55, "pachpan"], [56, "chhappan"],
  [57, "sattavan"], [58, "atthavan"], [59, "unsath unasath"], [60, "saath sath"],
];
const HI_MAP = new Map<string, number>();
for (const [v, words] of HI) for (const w of words.split(" ")) HI_MAP.set(w, v);
const NEEDS_KEYWORD = new Set(["ek", "do"]);

export function normalizeNumbers(text: string, isKeyword: (w: string) => boolean = () => false): string {
  const tokens = asciiDigits(text.toLowerCase()).replace(/-/g, " ").split(/\s+/).filter(Boolean);
  const clean = (t: string) => t.replace(/[.,;:!?'"]/g, "");
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = clean(tokens[i]);
    if (tok in EN_TENS) {
      const next = clean(tokens[i + 1] ?? "");
      if (next in EN_UNITS && EN_UNITS[next] >= 1 && EN_UNITS[next] <= 9) {
        out.push(String(EN_TENS[tok] + EN_UNITS[next]));
        i++;
      } else out.push(String(EN_TENS[tok]));
    } else if (tok in EN_UNITS) {
      out.push(String(EN_UNITS[tok]));
    } else if (HI_MAP.has(tok)) {
      if (NEEDS_KEYWORD.has(tok)) {
        const near = isKeyword(clean(tokens[i - 1] ?? "")) || isKeyword(clean(tokens[i + 1] ?? ""));
        out.push(near ? String(HI_MAP.get(tok)) : tokens[i]);
      } else out.push(String(HI_MAP.get(tok)));
    } else out.push(tokens[i]);
  }
  return out
    .join(" ")
    .replace(/\b(?:saade|sade|saadhe)\s+(\d+)/g, (_, n) => `${n}.5`)
    .replace(/\bsawa\s+(\d+)/g, (_, n) => `${n}.25`)
    .replace(/\bpaune\s+(\d+)/g, (_, n) => `${Number(n) - 1}.75`)
    .replace(/\bdedh\b/g, "1.5")
    .replace(/\bdhai\b/g, "2.5");
}

/** "9 8 7 6 5 double 4 3 2 1 0" / "nine eight ..." -> "9876544321 0" digits only. */
export function parsePhone(text: string): string {
  const t = normalizeNumbers(text).replace(/\b(?:double|dabal)\s+(\d)/g, "$1$1").replace(/\b(?:triple|treble)\s+(\d)/g, "$1$1$1");
  let digits = t.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}
