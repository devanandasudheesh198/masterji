import { dayName } from "./dates";
import { NAMES } from "./names-more";

export type Lang = "en" | "hi" | "mr" | "ta" | "kn" | "ml" | "te" | "bn";

/**
 * stt = language the speech engine listens for.
 * tts = voice used to speak replies in that language.
 * pack = built-in reply wording. English and Hindi are written by hand. For the
 * other six languages the English reply is translated by Claude at run time
 * (see /api/translate); without an Anthropic key they are spoken in English.
 */
export const LANGS: { code: Lang; label: string; stt: string; tts: string; pack: "en" | "hi" }[] = [
  { code: "en", label: "English", stt: "en-IN", tts: "en-IN", pack: "en" },
  { code: "hi", label: "हिन्दी", stt: "hi-IN", tts: "hi-IN", pack: "hi" },
  { code: "mr", label: "मराठी", stt: "mr-IN", tts: "mr-IN", pack: "en" },
  { code: "ta", label: "தமிழ்", stt: "ta-IN", tts: "ta-IN", pack: "en" },
  { code: "kn", label: "ಕನ್ನಡ", stt: "kn-IN", tts: "kn-IN", pack: "en" },
  { code: "ml", label: "മലയാളം", stt: "ml-IN", tts: "ml-IN", pack: "en" },
  { code: "te", label: "తెలుగు", stt: "te-IN", tts: "te-IN", pack: "en" },
  { code: "bn", label: "বাংলা", stt: "bn-IN", tts: "bn-IN", pack: "en" },
];

export type SetLike = {
  name: string;
  garment: string;
  items: { name: string; value: number }[];
  fit?: string;
  dueOn?: string | null;
};

export interface Pack {
  say: {
    askName: string;
    askGarment: string;
    askMeasures: string;
    askPhone: string;
    badPhone: string;
    tooNoisy: string;
    unknown: string;
    silence: string;
    silenceStop: string;
    whatToChange: string;
    cancelled: string;
    okay: string;
    micBlocked: string;
    askSave: string;
  };
  set(s: SetLike): string; // "Anitha, blouse. Shoulder 14, bust 36."
  phone(digits: string): string;
  confirm(s: SetLike, phone?: string): string;
  saved(s: SetLike): string;
  askWhich(measure: string, options: number[]): string;
  askAgain(measure: string, value: number): string;
  pickCustomer(names: string[], allowNew: boolean): string;
  notFound(name: string): string;
  noSets(name: string): string;
  retrieved(s: SetLike): string;
  edited(s: SetLike): string;
  reverted(s: SetLike): string;
  pendingNone(day: string | null): string;
  pendingList(day: string | null, rows: { name: string; garment: string; dueOn: string | null }[]): string;
  delivered(name: string, garment: string): string;
  nothingToDeliver(name: string): string;
}

const num = {
  en: (v: number) => {
    const w = Math.floor(v);
    const f = Math.round((v - w) * 100) / 100;
    if (f === 0) return String(w);
    if (f === 0.5) return `${w} and a half`;
    if (f === 0.25) return `${w} and a quarter`;
    if (f === 0.75) return `${w} and three quarters`;
    return String(v).replace(".", " point ");
  },
  hi: (v: number) => {
    const w = Math.floor(v);
    const f = Math.round((v - w) * 100) / 100;
    if (f === 0) return String(w);
    if (f === 0.5) return `साढ़े ${w}`;
    if (f === 0.25) return `${w} और एक चौथाई`;
    if (f === 0.75) return `${w} और तीन चौथाई`;
    return String(v).replace(".", " दशमलव ");
  },
};

const HI_LABEL: Record<string, string> = {
  Shoulder: "कंधा", Chest: "छाती", Waist: "कमर", Length: "लंबाई", Sleeve: "आस्तीन", Hip: "हिप", Neck: "गला",
  Thigh: "जांघ", Knee: "घुटना", Bottom: "मोहरी", Armhole: "आर्महोल", Inseam: "इनसीम", Bust: "बस्ट",
  Shirt: "शर्ट", Pant: "पैंट", Kurta: "कुर्ता", Blouse: "ब्लाउज़", Suit: "सूट", Sherwani: "शेरवानी",
  Salwar: "सलवार", Pajama: "पजामा", Coat: "कोट", Waistcoat: "वास्कट", Lehenga: "लहंगा",
  "Slim fit": "स्लिम फ़िट", "Regular fit": "रेगुलर फ़िट", "Loose fit": "ढीली फ़िट", "Tight fit": "टाइट फ़िट", "Comfort fit": "कम्फ़र्ट फ़िट",
};
const hiL = (k: string) => HI_LABEL[k] ?? k;
const digitsSpoken = (d: string) => d.split("").join(" ");

export const en: Pack = {
  say: {
    askName: "Whose measurements are these?",
    askGarment: "Which garment is it?",
    askMeasures: "I did not hear any measurements. Please say them, like shoulder 14, waist 30.",
    askPhone: "What is their phone number? Say skip if you do not have it.",
    badPhone: "That does not sound like 10 digits. Please say the phone number again, or say skip.",
    tooNoisy: "It is too noisy and I could not hear that clearly. Please say it again.",
    unknown: "Sorry, I did not understand. You can say, Anitha, blouse, shoulder 14, waist 30.",
    silence: "I am listening. Please go ahead.",
    silenceStop: "I will wait. Tap the microphone when you are ready.",
    whatToChange: "Okay. Tell me what to change, for example, waist 32. Or say cancel.",
    cancelled: "Cancelled. Nothing was saved.",
    okay: "Okay.",
    micBlocked: "The microphone is blocked. Please allow it in your browser.",
    askSave: "Save?",
  },
  set: (s) =>
    `${s.name}, ${s.garment}. ${s.items.map((i) => `${i.name} ${num.en(i.value)}`).join(", ")}.` +
    `${s.fit ? ` ${s.fit}.` : ""}${s.dueOn ? ` Due ${dayName(s.dueOn, "en")}.` : ""}`,
  phone: (d) => `Phone ${digitsSpoken(d)}.`,
  confirm(s, phone) {
    return `${this.set(s)}${phone ? ` ${this.phone(phone)}` : ""} Save?`;
  },
  saved(s) {
    return `Saved. ${this.set(s)}`;
  },
  askWhich: (m, o) => `I heard ${m} ${o.map(num.en).join(" or ")}. Which one?`,
  askAgain: (m, v) => `I am not sure about ${m} ${num.en(v)}. Please say the ${m} again.`,
  pickCustomer: (names, allowNew) =>
    `Which customer? ${names.map((n, i) => `${i + 1}, ${n}`).join(". ")}.${allowNew ? " Or say new." : ""}`,
  notFound: (n) => `I could not find ${n || "that customer"}.`,
  noSets: (n) => `${n} has no measurements yet.`,
  retrieved(s) {
    return this.set(s);
  },
  edited(s) {
    return `Updated. ${this.set(s)} Is that right?`;
  },
  reverted(s) {
    return `Reverted. ${this.set(s)}`;
  },
  pendingNone: (d) => `Nothing is pending${d ? ` for ${dayName(d, "en")}` : ""}.`,
  pendingList: (d, rows) =>
    `${rows.length} ${rows.length === 1 ? "order" : "orders"} pending${d ? ` for ${dayName(d, "en")}` : ""}. ` +
    rows.map((r) => `${r.name}, ${r.garment}${!d && r.dueOn ? `, due ${dayName(r.dueOn, "en")}` : ""}`).join(". ") + ".",
  delivered: (n, g) => `Marked delivered. ${n}, ${g}.`,
  nothingToDeliver: (n) => `${n} has nothing pending to deliver.`,
};

export const hi: Pack = {
  say: {
    askName: "ये किसके नाप हैं?",
    askGarment: "कौन सा कपड़ा है?",
    askMeasures: "मुझे कोई नाप सुनाई नहीं दिया। कृपया बोलिए, जैसे कंधा 14, कमर 30।",
    askPhone: "उनका फ़ोन नंबर क्या है? नहीं है तो स्किप बोलिए।",
    badPhone: "ये 10 अंक नहीं लगते। कृपया फ़ोन नंबर दोबारा बोलिए, या स्किप बोलिए।",
    tooNoisy: "बहुत शोर है, मैं ठीक से सुन नहीं पाया। कृपया दोबारा बोलिए।",
    unknown: "माफ़ कीजिए, मैं समझा नहीं। आप बोल सकते हैं: अनीता, ब्लाउज़, कंधा 14, कमर 30।",
    silence: "मैं सुन रहा हूँ। बोलिए।",
    silenceStop: "मैं इंतज़ार करता हूँ। तैयार हों तो माइक दबाइए।",
    whatToChange: "ठीक है। बताइए क्या बदलना है, जैसे कमर 32। या कैंसल बोलिए।",
    cancelled: "रद्द किया। कुछ सेव नहीं हुआ।",
    okay: "ठीक है।",
    micBlocked: "माइक बंद है। कृपया ब्राउज़र में माइक की अनुमति दें।",
    askSave: "सेव करूँ?",
  },
  set: (s) =>
    `${s.name}, ${hiL(s.garment)}। ${s.items.map((i) => `${hiL(i.name)} ${num.hi(i.value)}`).join(", ")}।` +
    `${s.fit ? ` ${hiL(s.fit)}।` : ""}${s.dueOn ? ` डिलीवरी ${dayName(s.dueOn, "hi")}।` : ""}`,
  phone: (d) => `फ़ोन ${digitsSpoken(d)}।`,
  confirm(s, phone) {
    return `${this.set(s)}${phone ? ` ${this.phone(phone)}` : ""} सेव करूँ?`;
  },
  saved(s) {
    return `सेव हो गया। ${this.set(s)}`;
  },
  askWhich: (m, o) => `मैंने ${hiL(m)} ${o.map(num.hi).join(" या ")} सुना। कौन सा सही है?`,
  askAgain: (m, v) => `मुझे ${hiL(m)} ${num.hi(v)} पर यकीन नहीं है। कृपया ${hiL(m)} दोबारा बोलिए।`,
  pickCustomer: (names, allowNew) =>
    `कौन सा ग्राहक? ${names.map((n, i) => `${i + 1}, ${n}`).join("। ")}।${allowNew ? " या नया बोलिए।" : ""}`,
  notFound: (n) => `मुझे ${n || "वो ग्राहक"} नहीं मिला।`,
  noSets: (n) => `${n} के अभी कोई नाप नहीं हैं।`,
  retrieved(s) {
    return this.set(s);
  },
  edited(s) {
    return `बदल दिया। ${this.set(s)} क्या ये सही है?`;
  },
  reverted(s) {
    return `वापस कर दिया। ${this.set(s)}`;
  },
  pendingNone: (d) => `${d ? `${dayName(d, "hi")} के लिए ` : ""}कुछ बाकी नहीं है।`,
  pendingList: (d, rows) =>
    `${d ? `${dayName(d, "hi")} के लिए ` : ""}${rows.length} ऑर्डर बाकी हैं। ` +
    rows.map((r) => `${r.name}, ${hiL(r.garment)}${!d && r.dueOn ? `, ${dayName(r.dueOn, "hi")}` : ""}`).join("। ") + "।",
  delivered: (n, g) => `डिलीवर किया गया। ${n}, ${hiL(g)}।`,
  nothingToDeliver: (n) => `${n} का कुछ डिलीवर करना बाकी नहीं है।`,
};

export const packFor = (lang: Lang): Pack => (LANGS.find((l) => l.code === lang)?.pack === "hi" ? hi : en);
/** Name shown on screen (all languages). */
export const label = (lang: Lang, key: string): string =>
  lang === "hi" ? hiL(key) : (NAMES[lang]?.[key] ?? key);
/** Name inside a spoken sentence: Hindi words only for Hindi; other languages are spoken as English then translated. */
export const spokenLabel = (lang: Lang, key: string): string => (packFor(lang) === hi ? hiL(key) : key);
