import { describe, expect, it } from "vitest";
import { account, risks, sentences } from "./coverage.ts";

describe("sentences", () => {
  it("does not break at legal abbreviations and citations", () => {
    const text =
      "See 26 U.S.C. 6041 and Treas. Reg. § 1.6041-1(a). Pub. L. No. 119-21 amended it. File by Jan. 31.";
    expect(sentences(text)).toEqual([
      "See 26 U.S.C. 6041 and Treas. Reg. § 1.6041-1(a).",
      "Pub. L. No. 119-21 amended it.",
      "File by Jan. 31.",
    ]);
  });

  it("treats each item of a list as its own statement", () => {
    expect(sentences("The statement shows— the name; and the amount.")).toEqual([
      "The statement shows— the name; and the amount.",
    ]);
  });
});

describe("risks", () => {
  it.each([
    ["Payments of $2,000 or more are reported.", ["amount"]],
    ["It applies after December 31, 2025.", ["date"]],
    ["Returns are filed as in section 6042.", ["citation"]],
    ["A payor shall file unless the payee is exempt.", ["duty", "exception"]],
    ["Notwithstanding the above, it may not be waived.", ["duty", "exception"]],
    ["This part has a short history.", []],
  ])("names what makes %j worth a second look", (text, expected) => {
    expect(risks(text)).toEqual(expected);
  });
});

describe("account", () => {
  const text = "Payors shall file a return. Payments under $600 are excluded. See the history.";

  it("lists the sentences no quote and no reason covers", () => {
    const found = account(text, { quotes: ["shall file a return"], noRule: [] });
    expect(found.total).toBe(3);
    expect(found.open).toEqual([
      { sentence: "Payments under $600 are excluded.", risks: ["amount", "exception"] },
      { sentence: "See the history.", risks: [] },
    ]);
  });

  it("closes a sentence marked as stating no rule, unless it carries a risk", () => {
    const found = account(text, {
      quotes: ["Payors shall file a return."],
      noRule: ["Payments under $600 are excluded.", "See the history."],
    });
    expect(found.open.map((item) => item.sentence)).toEqual(["Payments under $600 are excluded."]);
  });

  it("does not let a quote of a few words cover a whole sentence with another risk in it", () => {
    const found = account("Payors shall file unless the payee is exempt.", {
      quotes: ["Payors shall file"],
      noRule: [],
    });
    expect(found.open).toHaveLength(1);
  });

  it("does not let one word stand for a sentence", () => {
    const found = account("The agency keeps a copy of every form.", {
      quotes: ["form"],
      noRule: [],
    });
    expect(found.open).toHaveLength(1);
  });
});
