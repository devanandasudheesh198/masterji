import { DAYS } from "./names-more";

// "Friday", "kal" (tomorrow), "aaj" (today) ... -> "YYYY-MM-DD" in local time.

const WEEKDAYS: Record<string, number> = {
  sunday: 0, ravivar: 0, ravivaar: 0, itwar: 0, itvar: 0, रविवार: 0,
  monday: 1, somvar: 1, somwar: 1, somvaar: 1, सोमवार: 1,
  tuesday: 2, mangalvar: 2, mangalwar: 2, mangalvaar: 2, मंगलवार: 2,
  wednesday: 3, budhvar: 3, budhwar: 3, budhvaar: 3, बुधवार: 3,
  thursday: 4, guruvar: 4, guruwar: 4, veervar: 4, brihaspativar: 4, गुरुवार: 4,
  friday: 5, shukravar: 5, shukrawar: 5, shukravaar: 5, शुक्रवार: 5,
  saturday: 6, shanivar: 6, shaniwar: 6, shanivaar: 6, शनिवार: 6,
};
const TODAY = new Set(["today", "aaj", "आज"]);
const TOMORROW = new Set(["tomorrow", "kal", "कल"]);
const DAY_AFTER = new Set(["parso", "parson", "परसों"]);

export const WEEKDAY_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const WEEKDAY_HI = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];

export function isoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

export function parseDay(text: string, now = new Date()): string | null {
  const words = text.toLowerCase().split(/[\s,.;:!?]+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w === "day" && words[i + 1] === "after" && words[i + 2] === "tomorrow") return isoLocal(addDays(now, 2));
    if (DAY_AFTER.has(w)) return isoLocal(addDays(now, 2));
    if (TOMORROW.has(w)) return isoLocal(addDays(now, 1));
    if (TODAY.has(w)) return isoLocal(addDays(now, 0));
    if (w in WEEKDAYS) return isoLocal(addDays(now, (WEEKDAYS[w] - now.getDay() + 7) % 7));
  }
  return null;
}

export function dayName(iso: string, lang: string, now = new Date()): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const diff = Math.round((date.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  const more = DAYS[lang];
  if (diff === 0) return more ? more.today : lang === "hi" ? "आज" : "today";
  if (diff === 1) return more ? more.tomorrow : lang === "hi" ? "कल" : "tomorrow";
  const wd = (more ? more.week : lang === "hi" ? WEEKDAY_HI : WEEKDAY_EN)[date.getDay()];
  if (diff > 1 && diff < 7) return wd;
  return `${wd} ${d}/${m}`;
}
