import { describe, expect, it } from "vitest";
import { addressLabel, paragraph, quoteWords } from "./address.ts";

describe("addressLabel", () => {
  it.each([
    ["/us/usc/t26/s6041/a", "26 U.S.C. § 6041(a)"],
    ["/us/cfr/t26/s1.6041-1/a/1", "26 CFR § 1.6041-1(a)(1)"],
    ["/us/pl/119/21/s70433", "Pub. L. 119-21 § 70433"],
    ["/us/pl/119/21/s70433/a/1", "Pub. L. 119-21 § 70433(a)(1)"],
    ["something else", "something else"],
  ])("writes %s the way a lawyer does", (address, label) => {
    expect(addressLabel(address)).toBe(label);
  });
});

describe("paragraph", () => {
  it("separates the address from the words and counts how deep it sits", () => {
    expect(paragraph("/us/usc/t26/s6041/a/1: Payments.")).toEqual({
      mark: "(1)",
      depth: 2,
      words: "Payments.",
    });
    expect(paragraph("Information at source")).toEqual({
      mark: "",
      depth: 0,
      words: "Information at source",
    });
  });

  it("gives the words of a quote without its address", () => {
    expect(quoteWords("/us/usc/t26/s6041: Payments.")).toBe("Payments.");
  });
});
