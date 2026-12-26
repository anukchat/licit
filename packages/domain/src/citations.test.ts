import { describe, expect, it } from "vitest";
import { citations } from "./citations.ts";

const usTax = { title: "26", section: "/us/usc/t26" };

describe("citations", () => {
  it("finds the places a passage points to", () => {
    const text =
      "Under § 1.6041-2 and section 6041(a)(1), as amended by Pub. L. 119-21, see 26 U.S.C. 6045 and §§ 1.6049-4.";
    expect(citations(text, usTax)).toEqual([
      "/us/cfr/t26/s1.6041-2",
      "/us/cfr/t26/s1.6049-4",
      "/us/usc/t26/s6041/a/1",
      "/us/usc/t26/s6045",
      "/us/pl/119/21",
    ]);
  });

  it("reads regulation numbers that hold brackets", () => {
    expect(citations("See § 301.6103(h)(2)-1(b).", usTax)).toEqual([
      "/us/cfr/t26/s301.6103(h)(2)-1/b",
    ]);
  });

  it("does not guess what a bare section number means", () => {
    expect(citations("See section 6041 and § 1.6041-1.", {})).toEqual([]);
  });

  it("leaves a section of a named Act alone", () => {
    expect(citations("section 101 of the Tax Reform Act", usTax)).toEqual([]);
  });
});
