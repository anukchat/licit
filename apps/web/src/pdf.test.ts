import { describe, expect, it } from "vitest";
import { findPage, holds } from "./pdf.ts";

const quote = "Section 6041(a) is amended by striking ``$600'' and inserting ``$2,000''.";

describe("findPage", () => {
  it("finds the page holding the quote, however it is broken into lines", () => {
    const pages = [
      "Contents",
      "(a) In General.--Section 6041(a) is amen- ded by striking ``$600'' and inserting ``$2,000''.",
    ];
    expect(findPage(pages, quote)).toBe(2);
  });

  it("prefers where the quote begins to a page that shares only its common ending", () => {
    const long = `${quote} It shall apply with respect to payments made after December 31, 2025.`;
    const pages = [
      "It shall apply with respect to payments made after December 31, 2025.",
      "Section 6041(a) is amended by striking ``$600'' and inserting",
    ];
    expect(findPage(pages, long)).toBe(2);
  });

  it("opens the first page when the words are not found", () => {
    expect(findPage(["Contents"], quote)).toBe(1);
  });
});

describe("holds", () => {
  it("marks the line on which the quote starts, after other words", () => {
    expect(holds(quote, "(a) IN GENERAL.--Section 6041(a) is amended by striking “$600”")).toBe(
      true,
    );
  });

  it("marks a line of the quote, not a stray short word", () => {
    expect(holds(quote, "amended by striking ``$600''")).toBe(true);
    expect(holds(quote, "by")).toBe(false);
  });
});
