import { describe, expect, it } from "vitest";
import { replacedFigures } from "./replaced.ts";

const amendment = {
  text: "Section 6041(a) is amended by striking ``$600'' and inserting ``$2,000''.",
  applies: "shall apply with respect to payments made after December 31, 2025.",
};
const found = (claim: string, asked = "") => replacedFigures(claim, [amendment], asked);

describe("replacedFigures", () => {
  it("finds an old amount stated for a year the change covers", () => {
    expect(found("For 2026 you file if you pay $600 or more.")).toEqual([
      { old: "$600", new: "$2,000", after: 2025, wording: amendment.text },
    ]);
  });

  it("takes the year from the user when the statement names none", () => {
    expect(found("You file if you pay $600 or more.", "Do I file for 2026?")).toHaveLength(1);
  });

  it.each([
    "For 2025 you file if you pay $600 or more.",
    "The amount rose from $600 to $2,000 for payments made in 2026.",
    "For 2026 you file if you pay $2,000 or more.",
  ])("leaves alone: %s", (claim) => {
    expect(found(claim)).toEqual([]);
  });

  it("ignores a change that does not say from when it applies", () => {
    const undated = [{ text: amendment.text }];
    expect(replacedFigures("For 2026 pay $600.", undated)).toEqual([]);
  });
});
