import { describe, expect, it } from "vitest";
import { normalizeNumbers, parsePhone } from "./numbers";
import { parseTranscript } from "./parser";
import { classify, answerOf, pickIndex, pickNumber } from "./intent";
import { rankCustomers } from "./match";
import { flagUncertain } from "./uncertain";
import { parseDay, isoLocal } from "./dates";
import { en, hi, LANGS, label, packFor, type Lang } from "./i18n";
import { ui } from "./ui";
import { codeMatches, hashCode, newCode } from "./otp";

const m = (s: string) => Object.fromEntries(parseTranscript(s).measurements.map((x) => [x.name, x.value]));

describe("spoken numbers", () => {
  it("English words", () => expect(m("Anitha blouse shoulder fourteen bust thirty six waist thirty")).toEqual({ Shoulder: 14, Bust: 36, Waist: 30 }));
  it("mixed Hindi and English", () => expect(m("Anitha ki blouse, shoulder fourteen, waist battis")).toEqual({ Shoulder: 14, Waist: 32 }));
  it("Hindi halves and quarters", () => expect(m("Ramesh shirt kandha saade solah chhaati paune satrah")).toEqual({ Shoulder: 16.5, Chest: 16.75 }));
  it("native digits", () => expect(m("Anitha blouse waist ३२ bust ௩௬")).toEqual({ Waist: 32, Bust: 36 }));
  it("does not turn 'do' into 2", () => expect(m("Anitha blouse waist likh do bust 36")).toEqual({ Bust: 36 }));
  it("keeps 'ek' as 1 next to a measure", () => expect(normalizeNumbers("kamar ek", (w) => w === "kamar")).toContain("1"));
  it("phone numbers", () => {
    expect(parsePhone("9 8 7 6 5 double 4 3 2 1")).toBe("9876544321");
    expect(parsePhone("plus 91 98765 43210")).toBe("9876543210");
  });
});

describe("intents", () => {
  it("dictation with a due day", () => {
    const i = classify("Anitha blouse shoulder 14 waist 30 delivery friday", new Date(2026, 10, 30));
    expect(i.type).toBe("dictation");
    if (i.type === "dictation") expect(i.dueOn).toBe("2026-12-04");
  });
  it("retrieval", () => expect(classify("Anitha's blouse measurements")).toEqual({ type: "retrieve", name: "Anitha", garment: "Blouse" }));
  it("retrieval, Hinglish", () => expect(classify("Anitha ka blouse ka naap batao")).toMatchObject({ type: "retrieve", name: "Anitha" }));
  it("edit", () => expect(classify("change Anitha's waist to 31")).toEqual({ type: "edit", name: "Anitha", garment: "", measure: "Waist", value: 31 }));
  it("pending", () => expect(classify("what's pending for Friday", new Date(2026, 10, 30))).toEqual({ type: "pending", day: "2026-12-04" }));
  it("delivered", () => expect(classify("Anitha blouse delivered")).toMatchObject({ type: "delivered", name: "Anitha", garment: "Blouse" }));
  it("yes / no / cancel", () => {
    expect(answerOf("haan sahi hai")).toBe("yes");
    expect(answerOf("no waist 32")).toBe("no");
    expect(answerOf("cancel")).toBe("cancel");
    expect(answerOf("banana")).toBeNull();
  });
  it("picks by number or word", () => {
    expect(pickIndex("two")).toBe(1);
    expect(pickIndex("new customer")).toBe("new");
    expect(pickNumber("thirty", [30, 36])).toBe(30);
    expect(pickNumber("the second one", [30, 36])).toBe(36);
  });
});

describe("dates", () => {
  const mon = new Date(2026, 10, 30); // Monday
  it("weekdays, today, tomorrow", () => {
    expect(parseDay("friday", mon)).toBe("2026-12-04");
    expect(parseDay("shukrawar ko", mon)).toBe("2026-12-04");
    expect(parseDay("kal", mon)).toBe(isoLocal(new Date(2026, 11, 1)));
    expect(parseDay("nothing", mon)).toBeNull();
  });
});

describe("customer matching", () => {
  const list = [{ name: "Anita Rao" }, { name: "Anitha" }, { name: "Ramesh Kumar" }, { name: "Imran Sheikh" }];
  it("exact is flagged", () => expect(rankCustomers("anitha", list)[0]).toMatchObject({ exact: true, customer: { name: "Anitha" } }));
  it("close spellings come back, best first, at most 3", () => {
    const r = rankCustomers("Anita", list);
    expect(r.length).toBeLessThanOrEqual(3);
    expect(r.map((x) => x.customer.name)).toContain("Anitha");
    expect(r.find((x) => x.customer.name === "Anitha")?.exact).toBe(false); // spelled differently: ask, never guess
  });
  it("Devanagari finds the Latin name", () => expect(rankCustomers("अनीता", list)[0].customer.name).toMatch(/Anit/));
  it("first name finds the full name", () => expect(rankCustomers("Ramesh", list)[0].customer.name).toBe("Ramesh Kumar"));
  it("unknown names match nothing", () => {
    expect(rankCustomers("Zubin", list)).toEqual([]);
    expect(rankCustomers("Meena", list)).toEqual([]);
  });
  it("two people with the same first name are both offered", () => {
    const r = rankCustomers("Ramesh", [{ name: "Ramesh Kumar" }, { name: "Ramesh Patil" }]);
    expect(r.filter((x) => x.exact)).toHaveLength(2);
  });
});

describe("noise safety net", () => {
  const p = parseTranscript;
  it("asks when alternatives disagree on a number", () => {
    const main = p("Anitha blouse waist 30 bust 36");
    const alt = p("Anitha blouse waist 36 bust 36");
    const r = flagUncertain(main, [alt]);
    expect(r.uncertain).toEqual([{ name: "Waist", options: [30, 36] }]);
  });
  it("trusts agreement", () => {
    const a = p("Anitha blouse waist 30");
    expect(flagUncertain(a, [a, a]).uncertain).toEqual([]);
  });
  it("very low confidence on a long sentence means say it again", () => {
    const a = p("Anitha blouse waist 30 bust 36 shoulder 14");
    expect(flagUncertain(a, [], 0.3).tooNoisy).toBe(true);
  });
  it("low confidence on one number makes it a re-ask", () => {
    const a = p("Anitha blouse waist 30");
    expect(flagUncertain(a, [], 0.3).uncertain).toEqual([{ name: "Waist", options: [30] }]);
  });
});

describe("read-back", () => {
  const s = { name: "Anitha", garment: "Blouse", items: [{ name: "Shoulder", value: 14 }, { name: "Bust", value: 36 }, { name: "Waist", value: 30.5 }] };
  it("English", () => expect(en.confirm(s)).toBe("Anitha, Blouse. Shoulder 14, Bust 36, Waist 30 and a half. Save?"));
  it("Hindi", () => expect(hi.confirm(s)).toContain("कमर साढ़े 30"));
});

describe("sign-in codes", () => {
  it("are 6 digits", () => {
    for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^\d{6}$/);
  });
  it("only the right code for the right phone matches", () => {
    const h = hashCode("9876543210", "042917");
    expect(codeMatches("9876543210", "042917", h)).toBe(true);
    expect(codeMatches("9876543210", " 042917 ", h)).toBe(true);
    expect(codeMatches("9876543210", "042918", h)).toBe(false);
    expect(codeMatches("9876543211", "042917", h)).toBe(false);
  });
});

describe("every language speaks and writes only its own words", () => {
  const set = (lang: Lang) => ({
    name: "Anitha",
    garment: label(lang, "Blouse"),
    items: ["Shoulder", "Bust", "Waist"].map((k, i) => ({ name: label(lang, k), value: [14, 36, 30.5][i] })),
    fit: label(lang, "Slim fit"),
    dueOn: "2026-12-04",
  });
  for (const l of LANGS.filter((x) => x.code !== "en")) {
    it(`${l.code}: no English in the read-back`, () => {
      const p = packFor(l.code);
      const texts = [p.confirm(set(l.code), "9876543210"), p.saved(set(l.code)), p.edited(set(l.code)), p.askWhich(label(l.code, "Waist"), [30, 36]),
        p.pickCustomer(["Anitha", "Anita"], true), p.pendingList("2026-12-04", [{ name: "Anitha", garment: label(l.code, "Blouse"), dueOn: null }]),
        p.noSets("Anitha"), p.delivered("Anitha", label(l.code, "Blouse")), ...Object.values(p.say)];
      for (const t of texts) expect(t.replace(/Anitha|Anita/g, "")).not.toMatch(/[A-Za-z]/);
    });
    it(`${l.code}: every on-screen string exists and is not English`, () => {
      const t = ui(l.code);
      const en = ui("en");
      for (const k of Object.keys(en) as (keyof typeof en)[]) {
        if (typeof en[k] === "string") expect(t[k], String(k)).not.toBe(en[k]);
      }
    });
  }
});
