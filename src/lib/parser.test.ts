import { describe, expect, it } from "vitest";
import { parseTranscript } from "./parser";

const m = (r: ReturnType<typeof parseTranscript>) =>
  Object.fromEntries(r.measurements.map((x) => [x.name, x.value]));

describe("parseTranscript", () => {
  it("parses the headline example", () => {
    const r = parseTranscript("Ramesh, shirt, shoulder 16, chest 38, length 28, slim fit");
    expect(r.customerName).toBe("Ramesh");
    expect(r.garment).toBe("Shirt");
    expect(r.fit).toBe("Slim fit");
    expect(m(r)).toEqual({ Shoulder: 16, Chest: 38, Length: 28 });
  });

  it("keeps the order the tailor spoke in", () => {
    const r = parseTranscript("Ramesh shirt length 28 chest 38 shoulder 16");
    expect(r.measurements.map((x) => x.name)).toEqual(["Length", "Chest", "Shoulder"]);
  });

  it("handles halves, quarters and decimals", () => {
    const r = parseTranscript("Sunita blouse chest 34 and a half waist 28 1/2 sleeve 11.25 neck 14 point 5");
    expect(m(r)).toEqual({ Chest: 34.5, Waist: 28.5, Sleeve: 11.25, Neck: 14.5 });
  });

  it("understands Hinglish", () => {
    const r = parseTranscript("Imran Sheikh ke kurta ka naap kandha 17 chhaati 40 kamar 36 lambai 42 dheela");
    expect(r.customerName).toBe("Imran Sheikh");
    expect(r.garment).toBe("Kurta");
    expect(r.fit).toBe("Loose fit");
    expect(m(r)).toEqual({ Shoulder: 17, Chest: 40, Waist: 36, Length: 42 });
  });

  it("understands filler words like 'is' and 'hai'", () => {
    const r = parseTranscript("Mohan pant waist is 32 length hai 40");
    expect(m(r)).toEqual({ Waist: 32, Length: 40 });
  });

  it("handles number-first speech", () => {
    const r = parseTranscript("Mohan pant 32 waist 40 length 38 hip");
    expect(m(r)).toEqual({ Waist: 32, Length: 40, Hip: 38 });
  });

  it("a corrected value wins", () => {
    const r = parseTranscript("Ramesh shirt chest 38 no wait chest 39");
    expect(m(r)).toEqual({ Chest: 39 });
  });

  it("finds a name after the garment", () => {
    expect(parseTranscript("shirt for Ramesh chest 38").customerName).toBe("Ramesh");
    expect(parseTranscript("shirt Ramesh chest 38").customerName).toBe("Ramesh");
  });

  it("does not throw on nonsense and leaves fields blank", () => {
    const r = parseTranscript("hello how are you");
    expect(r.garment).toBe("");
    expect(r.measurements).toEqual([]);
    expect(parseTranscript("").customerName).toBe("");
  });

  it("ignores absurd numbers", () => {
    expect(parseTranscript("Ramesh shirt chest 3800").measurements).toEqual([]);
  });
});
