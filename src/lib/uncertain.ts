import type { ParsedRecord } from "./parser";

export type Uncertain = { name: string; options: number[] };

/**
 * Noise safety net. The speech engine gives several guesses ("alternatives").
 * If they disagree about a number, that number is uncertain and we ask about
 * just that one: "I heard waist 30 or 36, which one?".
 *
 * `confidence` is the engine's own score (0 = unknown). A very low score on the
 * whole sentence means we did not hear it well enough to trust any number.
 */
export function flagUncertain(
  main: ParsedRecord,
  alternatives: ParsedRecord[],
  confidence = 0,
): { uncertain: Uncertain[]; tooNoisy: boolean } {
  const uncertain: Uncertain[] = [];
  for (const m of main.measurements) {
    const options = [m.value];
    for (const alt of alternatives) {
      const v = alt.measurements.find((x) => x.name === m.name)?.value;
      if (v !== undefined && !options.includes(v)) options.push(v);
    }
    if (options.length > 1) uncertain.push({ name: m.name, options: options.slice(0, 3) });
  }
  const lowScore = confidence > 0 && confidence < 0.5;
  if (lowScore) {
    if (main.measurements.length > 2) return { uncertain: [], tooNoisy: true };
    for (const m of main.measurements)
      if (!uncertain.some((u) => u.name === m.name)) uncertain.push({ name: m.name, options: [m.value] });
  }
  return { uncertain, tooNoisy: false };
}
