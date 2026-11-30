// Fuzzy name matching that survives accents, spellings (Anita/Anitha) and Devanagari.

const DEVA: Record<string, string> = {
  क: "k", ख: "k", ग: "g", घ: "g", च: "c", छ: "c", ज: "j", झ: "j", ट: "t", ठ: "t", ड: "d", ढ: "d",
  त: "t", थ: "t", द: "d", ध: "d", न: "n", ण: "n", प: "p", फ: "f", ब: "b", भ: "b", म: "m", य: "y",
  र: "r", ल: "l", व: "v", श: "s", ष: "s", स: "s", ह: "h", ळ: "l",
};

/** A rough "consonant skeleton": Anitha, Anita, अनीता all become "nt". */
export function skeleton(name: string): string {
  let s = "";
  for (const ch of name.toLowerCase()) s += DEVA[ch] ?? (/[a-z]/.test(ch) ? ch : /[ऀ-ॿ]/.test(ch) ? "" : " ");
  s = s
    .replace(/sh|ch/g, "c")
    .replace(/th|dh|kh|gh|bh|ph/g, (m) => (m === "ph" ? "f" : m[0]))
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    .replace(/[aeiou\s]/g, "")
    .replace(/(.)\1+/g, "$1");
  return s;
}

function lev(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}
const sim = (a: string, b: string) => (a || b ? 1 - lev(a, b) / Math.max(a.length, b.length, 1) : 0);

export const normName = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export type Candidate<T> = { customer: T; score: number; exact: boolean };

/** Best matches first. `exact` means the full name or the first name is spelled identically (ignoring capitals). */
export function rankCustomers<T extends { name: string }>(heard: string, customers: T[], n = 3): Candidate<T>[] {
  const h = normName(heard);
  const hs = skeleton(heard);
  if (!h) return [];
  return customers
    .map((customer) => {
      // identical spelling, or exactly the first name of a longer name ("Ramesh" for "Ramesh Kumar")
      const exact = normName(customer.name) === h || normName(customer.name).split(" ")[0] === h;
      const cs = skeleton(customer.name);
      // first-name-only ("Ramesh" for "Ramesh Kumar") is a good match too
      const first = skeleton(customer.name.split(" ")[0]);
      const s = Math.max(sim(hs, cs), sim(hs, first) * 0.95, sim(h, normName(customer.name)));
      return { customer, score: exact ? 1 : Math.min(s, 0.95), exact };
    })
    .filter((c) => c.score >= 0.7)
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}
