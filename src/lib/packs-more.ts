import { dayName } from "./dates";
import type { Lang, Pack, SetLike } from "./i18n";

/**
 * Spoken replies (and their on-screen captions) for Marathi, Tamil, Kannada,
 * Malayalam, Telugu and Bengali. AI-written, NOT yet checked by native speakers.
 * Each language is one `Words` object; makePack turns it into a full Pack.
 */
type Words = {
  say: Pack["say"];
  half: (w: number) => string;
  quarter: (w: number) => string;
  threeQ: (w: number) => string;
  point: string;
  due: string;
  phoneW: string;
  saved: string;
  updated: string;
  right: string;
  reverted: string;
  askWhich: (m: string, o: string[]) => string;
  askAgain: (m: string, v: number) => string;
  pickCustomer: (names: string[], allowNew: boolean) => string;
  notFound: (n: string) => string;
  noSets: (n: string) => string;
  pendingNone: (d: string | null) => string;
  pendingHead: (d: string | null, count: number) => string;
  delivered: (n: string, g: string) => string;
  nothingToDeliver: (n: string) => string;
  phoneEnding: (d: string) => string;
};

const spaced = (d: string) => d.split("").join(" ");
const numbered = (names: string[]) => names.map((n, i) => `${i + 1}, ${n}`).join(". ");

function makePack(lang: Lang, W: Words): Pack {
  const num = (v: number) => {
    const w = Math.floor(v);
    const f = Math.round((v - w) * 100) / 100;
    if (f === 0) return String(w);
    if (f === 0.5) return W.half(w);
    if (f === 0.25) return W.quarter(w);
    if (f === 0.75) return W.threeQ(w);
    return String(v).replace(".", ` ${W.point} `);
  };
  const set = (s: SetLike) =>
    `${s.name}, ${s.garment}. ${s.items.map((i) => `${i.name} ${num(i.value)}`).join(", ")}.` +
    `${s.fit ? ` ${s.fit}.` : ""}${s.dueOn ? ` ${W.due} ${dayName(s.dueOn, lang)}.` : ""}`;
  const phone = (d: string) => `${W.phoneW} ${spaced(d)}.`;
  const day = (d: string | null) => (d ? dayName(d, lang) : null);
  return {
    say: W.say,
    set,
    phone,
    confirm: (s, p) => `${set(s)}${p ? ` ${phone(p)}` : ""} ${W.say.askSave}`,
    saved: (s) => `${W.saved} ${set(s)}`,
    askWhich: (m, o) => W.askWhich(m, o.map(num)),
    askAgain: (m, v) => W.askAgain(m, v),
    pickCustomer: W.pickCustomer,
    notFound: W.notFound,
    noSets: W.noSets,
    retrieved: set,
    edited: (s) => `${W.updated} ${set(s)} ${W.right}`,
    reverted: (s) => `${W.reverted} ${set(s)}`,
    pendingNone: (d) => W.pendingNone(day(d)),
    pendingList: (d, rows) =>
      `${W.pendingHead(day(d), rows.length)} ` +
      rows.map((r) => `${r.name}, ${r.garment}${!d && r.dueOn ? `, ${dayName(r.dueOn, lang)}` : ""}`).join(". ") + ".",
    delivered: W.delivered,
    nothingToDeliver: W.nothingToDeliver,
    phoneEnding: W.phoneEnding,
  };
}

const mr = makePack("mr", {
  say: {
    askName: "हे कोणाचे माप आहे?", askGarment: "कोणते कपडे आहे?",
    askMeasures: "मला कोणतेही माप ऐकू आले नाही. कृपया सांगा, जसे खांदा 14, कंबर 30.",
    askPhone: "त्यांचा फोन नंबर काय आहे? नसेल तर स्किप म्हणा.",
    badPhone: "हे 10 अंकी वाटत नाही. कृपया फोन नंबर पुन्हा सांगा, किंवा स्किप म्हणा.",
    tooNoisy: "खूप आवाज आहे, मला नीट ऐकू आले नाही. कृपया पुन्हा सांगा.",
    unknown: "माफ करा, मला समजले नाही. तुम्ही म्हणू शकता: अनिता, ब्लाउज, खांदा 14, कंबर 30.",
    silence: "मी ऐकत आहे. बोला.", silenceStop: "मी वाट पाहतो. तयार झालात की माइक दाबा.",
    whatToChange: "ठीक आहे. काय बदलायचे ते सांगा, जसे कंबर 32. किंवा रद्द म्हणा.",
    cancelled: "रद्द केले. काहीही सेव्ह झाले नाही.", okay: "ठीक आहे.",
    micBlocked: "माइक बंद आहे. कृपया ब्राउझरमध्ये माइकला परवानगी द्या.", askSave: "सेव्ह करू?",
  },
  half: (w) => `साडे ${w}`, quarter: (w) => `${w} आणि पाव`, threeQ: (w) => `${w} आणि तीन पाव`, point: "दशांश",
  due: "डिलिव्हरी", phoneW: "फोन", saved: "सेव्ह झाले.", updated: "बदलले.", right: "हे बरोबर आहे का?", reverted: "परत केले.",
  askWhich: (m, o) => `मी ${m} ${o.join(" किंवा ")} ऐकले. कोणते बरोबर आहे?`,
  askAgain: (m, v) => `मला ${m} ${v} बद्दल खात्री नाही. कृपया ${m} पुन्हा सांगा.`,
  pickCustomer: (n, a) => `कोणता ग्राहक? ${numbered(n)}.${a ? " किंवा नवीन म्हणा." : ""}`,
  notFound: (n) => `मला ${n || "तो ग्राहक"} सापडला नाही.`, noSets: (n) => `${n} यांचे अजून माप नाही.`,
  pendingNone: (d) => `${d ? `${d} साठी ` : ""}काहीही बाकी नाही.`,
  pendingHead: (d, c) => `${d ? `${d} साठी ` : ""}${c} ऑर्डर बाकी आहेत.`,
  delivered: (n, g) => `डिलिव्हर केले. ${n}, ${g}.`, nothingToDeliver: (n) => `${n} यांचे काहीही डिलिव्हर करायचे बाकी नाही.`,
  phoneEnding: (d) => `फोन शेवट ${d}`,
});

const ta = makePack("ta", {
  say: {
    askName: "இது யாருடைய அளவுகள்?", askGarment: "எந்த உடை?",
    askMeasures: "எந்த அளவும் கேட்கவில்லை. தயவுசெய்து சொல்லுங்கள், எ.கா. தோள் 14, இடுப்பு 30.",
    askPhone: "அவர்களின் தொலைபேசி எண் என்ன? இல்லையென்றால் ஸ்கிப் என்று சொல்லுங்கள்.",
    badPhone: "இது 10 இலக்கமாகத் தெரியவில்லை. தொலைபேசி எண்ணை மீண்டும் சொல்லுங்கள், அல்லது ஸ்கிப் என்று சொல்லுங்கள்.",
    tooNoisy: "சத்தம் அதிகம், தெளிவாகக் கேட்கவில்லை. மீண்டும் சொல்லுங்கள்.",
    unknown: "மன்னிக்கவும், புரியவில்லை. இப்படிச் சொல்லலாம்: அனிதா, ரவிக்கை, தோள் 14, இடுப்பு 30.",
    silence: "கேட்டுக்கொண்டிருக்கிறேன். சொல்லுங்கள்.", silenceStop: "காத்திருக்கிறேன். தயாரானதும் மைக்கைத் தொடுங்கள்.",
    whatToChange: "சரி. எதை மாற்ற வேண்டும் என்று சொல்லுங்கள், எ.கா. இடுப்பு 32. அல்லது ரத்து என்று சொல்லுங்கள்.",
    cancelled: "ரத்து செய்யப்பட்டது. எதுவும் சேமிக்கப்படவில்லை.", okay: "சரி.",
    micBlocked: "மைக் தடுக்கப்பட்டுள்ளது. உலாவியில் மைக்கிற்கு அனுமதி கொடுங்கள்.", askSave: "சேமிக்கவா?",
  },
  half: (w) => `${w} மற்றும் அரை`, quarter: (w) => `${w} மற்றும் கால்`, threeQ: (w) => `${w} மற்றும் முக்கால்`, point: "புள்ளி",
  due: "டெலிவரி", phoneW: "தொலைபேசி", saved: "சேமிக்கப்பட்டது.", updated: "மாற்றப்பட்டது.", right: "இது சரியா?", reverted: "திரும்பப் பெறப்பட்டது.",
  askWhich: (m, o) => `${m} ${o.join(" அல்லது ")} என்று கேட்டேன். எது சரி?`,
  askAgain: (m, v) => `${m} ${v} பற்றி உறுதியில்லை. ${m} மீண்டும் சொல்லுங்கள்.`,
  pickCustomer: (n, a) => `எந்த வாடிக்கையாளர்? ${numbered(n)}.${a ? " அல்லது புதிது என்று சொல்லுங்கள்." : ""}`,
  notFound: (n) => `${n || "அந்த வாடிக்கையாளர்"} கிடைக்கவில்லை.`, noSets: (n) => `${n} க்கு இன்னும் அளவுகள் இல்லை.`,
  pendingNone: (d) => `${d ? `${d} க்கு ` : ""}எதுவும் நிலுவையில் இல்லை.`,
  pendingHead: (d, c) => `${d ? `${d} க்கு ` : ""}${c} ஆர்டர்கள் நிலுவையில் உள்ளன.`,
  delivered: (n, g) => `டெலிவரி செய்யப்பட்டது. ${n}, ${g}.`, nothingToDeliver: (n) => `${n} க்கு டெலிவரி செய்ய எதுவும் இல்லை.`,
  phoneEnding: (d) => `தொலைபேசி முடிவு ${d}`,
});

const kn = makePack("kn", {
  say: {
    askName: "ಇದು ಯಾರ ಅಳತೆಗಳು?", askGarment: "ಯಾವ ಬಟ್ಟೆ?",
    askMeasures: "ಯಾವ ಅಳತೆಯೂ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಹೇಳಿ, ಉದಾ: ಭುಜ 14, ಸೊಂಟ 30.",
    askPhone: "ಅವರ ಫೋನ್ ಸಂಖ್ಯೆ ಏನು? ಇಲ್ಲದಿದ್ದರೆ ಸ್ಕಿಪ್ ಎಂದು ಹೇಳಿ.",
    badPhone: "ಇದು 10 ಅಂಕಿಗಳಂತೆ ಕಾಣುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ಮತ್ತೆ ಹೇಳಿ, ಅಥವಾ ಸ್ಕಿಪ್ ಎನ್ನಿ.",
    tooNoisy: "ತುಂಬಾ ಗದ್ದಲ ಇದೆ, ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.",
    unknown: "ಕ್ಷಮಿಸಿ, ಅರ್ಥವಾಗಲಿಲ್ಲ. ಹೀಗೆ ಹೇಳಬಹುದು: ಅನಿತಾ, ಬ್ಲೌಸ್, ಭುಜ 14, ಸೊಂಟ 30.",
    silence: "ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ. ಹೇಳಿ.", silenceStop: "ನಾನು ಕಾಯುತ್ತೇನೆ. ಸಿದ್ಧವಾದಾಗ ಮೈಕ್ ಒತ್ತಿ.",
    whatToChange: "ಸರಿ. ಏನು ಬದಲಿಸಬೇಕು ಹೇಳಿ, ಉದಾ: ಸೊಂಟ 32. ಅಥವಾ ರದ್ದು ಎನ್ನಿ.",
    cancelled: "ರದ್ದುಮಾಡಲಾಗಿದೆ. ಏನೂ ಉಳಿಸಿಲ್ಲ.", okay: "ಸರಿ.",
    micBlocked: "ಮೈಕ್ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಮೈಕ್‌ಗೆ ಅನುಮತಿ ನೀಡಿ.", askSave: "ಉಳಿಸಲೇ?",
  },
  half: (w) => `${w} ಮತ್ತು ಅರ್ಧ`, quarter: (w) => `${w} ಮತ್ತು ಕಾಲು`, threeQ: (w) => `${w} ಮತ್ತು ಮುಕ್ಕಾಲು`, point: "ಪಾಯಿಂಟ್",
  due: "ಡೆಲಿವರಿ", phoneW: "ಫೋನ್", saved: "ಉಳಿಸಲಾಗಿದೆ.", updated: "ಬದಲಾಯಿಸಲಾಗಿದೆ.", right: "ಇದು ಸರಿಯೇ?", reverted: "ಹಿಂದಕ್ಕೆ ಪಡೆಯಲಾಗಿದೆ.",
  askWhich: (m, o) => `${m} ${o.join(" ಅಥವಾ ")} ಎಂದು ಕೇಳಿಸಿತು. ಯಾವುದು ಸರಿ?`,
  askAgain: (m, v) => `${m} ${v} ಬಗ್ಗೆ ಖಚಿತವಿಲ್ಲ. ದಯವಿಟ್ಟು ${m} ಮತ್ತೆ ಹೇಳಿ.`,
  pickCustomer: (n, a) => `ಯಾವ ಗ್ರಾಹಕ? ${numbered(n)}.${a ? " ಅಥವಾ ಹೊಸದು ಎನ್ನಿ." : ""}`,
  notFound: (n) => `${n || "ಆ ಗ್ರಾಹಕ"} ಸಿಗಲಿಲ್ಲ.`, noSets: (n) => `${n} ಅವರಿಗೆ ಇನ್ನೂ ಅಳತೆಗಳಿಲ್ಲ.`,
  pendingNone: (d) => `${d ? `${d} ಗೆ ` : ""}ಏನೂ ಬಾಕಿ ಇಲ್ಲ.`,
  pendingHead: (d, c) => `${d ? `${d} ಗೆ ` : ""}${c} ಆರ್ಡರ್‌ಗಳು ಬಾಕಿ ಇವೆ.`,
  delivered: (n, g) => `ಡೆಲಿವರಿ ಮಾಡಲಾಗಿದೆ. ${n}, ${g}.`, nothingToDeliver: (n) => `${n} ಅವರಿಗೆ ಡೆಲಿವರಿ ಮಾಡಲು ಏನೂ ಇಲ್ಲ.`,
  phoneEnding: (d) => `ಫೋನ್ ಕೊನೆಯ ಅಂಕಿ ${d}`,
});

const ml = makePack("ml", {
  say: {
    askName: "ഇത് ആരുടെ അളവുകളാണ്?", askGarment: "ഏത് വസ്ത്രമാണ്?",
    askMeasures: "ഒരു അളവും കേട്ടില്ല. ദയവായി പറയൂ, ഉദാ: തോൾ 14, അരക്കെട്ട് 30.",
    askPhone: "അവരുടെ ഫോൺ നമ്പർ എന്താണ്? ഇല്ലെങ്കിൽ സ്കിപ്പ് എന്ന് പറയൂ.",
    badPhone: "ഇത് 10 അക്കമായി തോന്നുന്നില്ല. ദയവായി ഫോൺ നമ്പർ വീണ്ടും പറയൂ, അല്ലെങ്കിൽ സ്കിപ്പ് എന്ന് പറയൂ.",
    tooNoisy: "വളരെ ശബ്ദമുണ്ട്, വ്യക്തമായി കേട്ടില്ല. ദയവായി വീണ്ടും പറയൂ.",
    unknown: "ക്ഷമിക്കണം, മനസ്സിലായില്ല. ഇങ്ങനെ പറയാം: അനിത, ബ്ലൗസ്, തോൾ 14, അരക്കെട്ട് 30.",
    silence: "ഞാൻ കേൾക്കുന്നുണ്ട്. പറയൂ.", silenceStop: "ഞാൻ കാത്തിരിക്കാം. തയ്യാറാകുമ്പോൾ മൈക്ക് അമർത്തൂ.",
    whatToChange: "ശരി. എന്താണ് മാറ്റേണ്ടത് എന്ന് പറയൂ, ഉദാ: അരക്കെട്ട് 32. അല്ലെങ്കിൽ റദ്ദാക്കുക എന്ന് പറയൂ.",
    cancelled: "റദ്ദാക്കി. ഒന്നും സേവ് ചെയ്തില്ല.", okay: "ശരി.",
    micBlocked: "മൈക്ക് തടഞ്ഞിരിക്കുന്നു. ബ്രൗസറിൽ മൈക്കിന് അനുമതി നൽകൂ.", askSave: "സേവ് ചെയ്യട്ടേ?",
  },
  half: (w) => `${w} ഒപ്പം പകുതി`, quarter: (w) => `${w} ഒപ്പം കാൽ`, threeQ: (w) => `${w} ഒപ്പം മുക്കാൽ`, point: "പോയിന്റ്",
  due: "ഡെലിവറി", phoneW: "ഫോൺ", saved: "സേവ് ചെയ്തു.", updated: "മാറ്റി.", right: "ഇത് ശരിയാണോ?", reverted: "തിരികെ മാറ്റി.",
  askWhich: (m, o) => `${m} ${o.join(" അല്ലെങ്കിൽ ")} എന്ന് കേട്ടു. ഏതാണ് ശരി?`,
  askAgain: (m, v) => `${m} ${v} ഉറപ്പില്ല. ദയവായി ${m} വീണ്ടും പറയൂ.`,
  pickCustomer: (n, a) => `ഏത് ഉപഭോക്താവ്? ${numbered(n)}.${a ? " അല്ലെങ്കിൽ പുതിയത് എന്ന് പറയൂ." : ""}`,
  notFound: (n) => `${n || "ആ ഉപഭോക്താവിനെ"} കണ്ടെത്താനായില്ല.`, noSets: (n) => `${n}-ന് ഇതുവരെ അളവുകൾ ഇല്ല.`,
  pendingNone: (d) => `${d ? `${d}-ന് ` : ""}ഒന്നും ബാക്കിയില്ല.`,
  pendingHead: (d, c) => `${d ? `${d}-ന് ` : ""}${c} ഓർഡറുകൾ ബാക്കിയുണ്ട്.`,
  delivered: (n, g) => `ഡെലിവറി ചെയ്തു. ${n}, ${g}.`, nothingToDeliver: (n) => `${n}-ന് ഡെലിവറി ചെയ്യാൻ ഒന്നുമില്ല.`,
  phoneEnding: (d) => `ഫോൺ അവസാന അക്കങ്ങൾ ${d}`,
});

const te = makePack("te", {
  say: {
    askName: "ఇవి ఎవరి కొలతలు?", askGarment: "ఏ దుస్తులు?",
    askMeasures: "ఏ కొలత వినిపించలేదు. దయచేసి చెప్పండి, ఉదా: భుజం 14, నడుము 30.",
    askPhone: "వారి ఫోన్ నంబర్ ఏమిటి? లేకపోతే స్కిప్ అని చెప్పండి.",
    badPhone: "ఇది 10 అంకెలుగా అనిపించడం లేదు. దయచేసి ఫోన్ నంబర్ మళ్ళీ చెప్పండి, లేదా స్కిప్ అని చెప్పండి.",
    tooNoisy: "చాలా శబ్దంగా ఉంది, స్పష్టంగా వినిపించలేదు. దయచేసి మళ్ళీ చెప్పండి.",
    unknown: "క్షమించండి, అర్థం కాలేదు. ఇలా చెప్పవచ్చు: అనిత, బ్లౌజ్, భుజం 14, నడుము 30.",
    silence: "నేను వింటున్నాను. చెప్పండి.", silenceStop: "నేను వేచి ఉంటాను. సిద్ధమైనప్పుడు మైక్ నొక్కండి.",
    whatToChange: "సరే. ఏమి మార్చాలో చెప్పండి, ఉదా: నడుము 32. లేదా రద్దు అని చెప్పండి.",
    cancelled: "రద్దు చేయబడింది. ఏమీ సేవ్ కాలేదు.", okay: "సరే.",
    micBlocked: "మైక్ బ్లాక్ చేయబడింది. దయచేసి బ్రౌజర్‌లో మైక్‌కు అనుమతి ఇవ్వండి.", askSave: "సేవ్ చేయమంటారా?",
  },
  half: (w) => `${w} మరియు అర`, quarter: (w) => `${w} మరియు పావు`, threeQ: (w) => `${w} మరియు ముప్పావు`, point: "పాయింట్",
  due: "డెలివరీ", phoneW: "ఫోన్", saved: "సేవ్ అయింది.", updated: "మార్చబడింది.", right: "ఇది సరైనదేనా?", reverted: "వెనక్కి మార్చబడింది.",
  askWhich: (m, o) => `${m} ${o.join(" లేదా ")} అని వినిపించింది. ఏది సరైనది?`,
  askAgain: (m, v) => `${m} ${v} గురించి ఖచ్చితంగా లేదు. దయచేసి ${m} మళ్ళీ చెప్పండి.`,
  pickCustomer: (n, a) => `ఏ కస్టమర్? ${numbered(n)}.${a ? " లేదా కొత్త అని చెప్పండి." : ""}`,
  notFound: (n) => `${n || "ఆ కస్టమర్"} దొరకలేదు.`, noSets: (n) => `${n} కు ఇంకా కొలతలు లేవు.`,
  pendingNone: (d) => `${d ? `${d} కు ` : ""}ఏదీ పెండింగ్‌లో లేదు.`,
  pendingHead: (d, c) => `${d ? `${d} కు ` : ""}${c} ఆర్డర్లు పెండింగ్‌లో ఉన్నాయి.`,
  delivered: (n, g) => `డెలివరీ చేయబడింది. ${n}, ${g}.`, nothingToDeliver: (n) => `${n} కు డెలివరీ చేయడానికి ఏమీ లేదు.`,
  phoneEnding: (d) => `ఫోన్ చివరి అంకెలు ${d}`,
});

const bn = makePack("bn", {
  say: {
    askName: "এগুলো কার মাপ?", askGarment: "কোন পোশাক?",
    askMeasures: "কোনো মাপ শুনতে পাইনি। অনুগ্রহ করে বলুন, যেমন কাঁধ 14, কোমর 30।",
    askPhone: "তাঁর ফোন নম্বর কী? না থাকলে স্কিপ বলুন।",
    badPhone: "এটি 10 সংখ্যার মতো মনে হচ্ছে না। অনুগ্রহ করে ফোন নম্বর আবার বলুন, বা স্কিপ বলুন।",
    tooNoisy: "অনেক আওয়াজ, পরিষ্কার শুনতে পাইনি। অনুগ্রহ করে আবার বলুন।",
    unknown: "দুঃখিত, বুঝতে পারিনি। এভাবে বলতে পারেন: অনিতা, ব্লাউজ, কাঁধ 14, কোমর 30।",
    silence: "আমি শুনছি। বলুন।", silenceStop: "আমি অপেক্ষা করছি। তৈরি হলে মাইক চাপুন।",
    whatToChange: "ঠিক আছে। কী বদলাতে হবে বলুন, যেমন কোমর 32। অথবা বাতিল বলুন।",
    cancelled: "বাতিল করা হয়েছে। কিছুই সেভ হয়নি।", okay: "ঠিক আছে।",
    micBlocked: "মাইক বন্ধ আছে। অনুগ্রহ করে ব্রাউজারে মাইকের অনুমতি দিন।", askSave: "সেভ করব?",
  },
  half: (w) => `${w} আর আধা`, quarter: (w) => `${w} আর সিকি`, threeQ: (w) => `${w} আর তিন সিকি`, point: "দশমিক",
  due: "ডেলিভারি", phoneW: "ফোন", saved: "সেভ হয়েছে।", updated: "বদলানো হয়েছে।", right: "এটা কি ঠিক আছে?", reverted: "আগের অবস্থায় ফেরানো হয়েছে।",
  askWhich: (m, o) => `আমি ${m} ${o.join(" অথবা ")} শুনেছি। কোনটি ঠিক?`,
  askAgain: (m, v) => `${m} ${v} নিয়ে নিশ্চিত নই। অনুগ্রহ করে ${m} আবার বলুন।`,
  pickCustomer: (n, a) => `কোন গ্রাহক? ${numbered(n)}।${a ? " অথবা নতুন বলুন।" : ""}`,
  notFound: (n) => `${n || "সেই গ্রাহককে"} খুঁজে পাইনি।`, noSets: (n) => `${n}-এর এখনও কোনো মাপ নেই।`,
  pendingNone: (d) => `${d ? `${d}-এর জন্য ` : ""}কিছুই বাকি নেই।`,
  pendingHead: (d, c) => `${d ? `${d}-এর জন্য ` : ""}${c}টি অর্ডার বাকি আছে।`,
  delivered: (n, g) => `ডেলিভারি হয়েছে। ${n}, ${g}।`, nothingToDeliver: (n) => `${n}-এর ডেলিভারি করার কিছু বাকি নেই।`,
  phoneEnding: (d) => `ফোনের শেষ ${d}`,
});

export const MORE_PACKS: Partial<Record<Lang, Pack>> = { mr, ta, kn, ml, te, bn };
