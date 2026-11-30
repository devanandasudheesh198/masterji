// Tailors write 16½, not 16.5. Show numbers the way they are used to.
export function formatValue(v: number): string {
  const whole = Math.floor(v);
  const frac = Math.round((v - whole) * 100) / 100;
  const glyph: Record<number, string> = { 0.25: "¼", 0.5: "½", 0.75: "¾" };
  if (frac === 0) return String(whole);
  if (glyph[frac]) return `${whole}${glyph[frac]}`;
  return String(Math.round(v * 100) / 100);
}

export function formatDate(d: Date | string, lang = "en"): string {
  return new Date(d).toLocaleDateString(`${lang === "en" ? "en" : lang}-IN-u-nu-latn`, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}
