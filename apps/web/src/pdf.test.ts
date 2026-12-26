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

  it("opens the first page when the words are not found", () => {
    expect(findPage(["Contents"], quote)).toBe(1);
  });
});

describe("holds", () => {
  it("marks a line of the quote, not a stray short word", () => {
    expect(holds(quote, "amended by striking ``$600''")).toBe(true);
    expect(holds(quote, "by")).toBe(false);
  });
});
