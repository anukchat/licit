import { describe, expect, it } from "vitest";
import { checkQuotes, type Draft } from "./extraction.ts";

const text = "Payments of $2,000 or more\n in a year shall be reported by January 31, 2027.";

const draft = (fields: Record<string, string>, quote: string): Draft => ({
  kind: "rule",
  facts: [{ quote, fields }],
  noRule: [],
});

describe("checkQuotes", () => {
  it("keeps a fact whose quote and figures are in the text", () => {
    const fields = { threshold: "$2,000", deadline: "January 31, 2027" };
    const found = checkQuotes(
      draft(fields, "$2,000 or more in a year shall be reported by January 31, 2027"),
      text,
    );
    expect(found.facts).toHaveLength(1);
    expect(found.dropped).toEqual([]);
  });

  it("drops a fact quoting words the text does not have", () => {
    const found = checkQuotes(draft({}, "Payments of $600 or more"), text);
    expect(found.facts).toEqual([]);
    expect(found.dropped[0]?.why).toBe("quote not in the text");
  });

  it("drops a fact stating a figure its quote does not show", () => {
    const found = checkQuotes(draft({ threshold: "$600" }, "shall be reported"), text);
    expect(found.dropped[0]?.why).toBe("$600 is not in the quote");
  });
});
