import { describe, expect, it } from "vitest";
import { matchBlocks, officialDocument } from "./official.ts";

const at = (sourceId: string) => officialDocument({ sourceId, url: "https://example.test/page" });

describe("officialDocument", () => {
  it("reads a public law from its PDF", () => {
    expect(at("library:/us/pl/119/21/s70433")).toEqual({
      kind: "pdf",
      url: "https://www.govinfo.gov/content/pkg/PLAW-119publ21/pdf/PLAW-119publ21.pdf",
    });
  });

  it("reads a regulation from the eCFR page of its section", () => {
    expect(at("library:/us/cfr/t26/s1.6041-1/a")).toEqual({
      kind: "page",
      url: "https://www.ecfr.gov/api/renderer/v1/content/enhanced/current/title-26?part=1&section=1.6041-1",
    });
  });

  it("uses the publisher's page for the rest, and leaves web sources alone", () => {
    expect(at("library:/us/usc/t26/s6041")).toEqual({
      kind: "page",
      url: "https://example.test/page",
    });
    expect(at("irs-i1099mec")).toBeUndefined();
  });
});

describe("matchBlocks", () => {
  const blocks = [
    { id: "B1", text: "Information returns" },
    {
      id: "B2",
      text: "(a) Payments of $2,000 or more. All persons engaged in a trade or business.",
    },
  ];

  it("finds the quoted words despite the address and punctuation around them", () => {
    const quote = "/us/usc/t26/s6041/a: Payments of $2,000 or more.—All persons engaged in a trade";
    expect(matchBlocks(blocks, quote)).toEqual(["B2"]);
  });

  it("finds nothing rather than guess", () => {
    expect(
      matchBlocks(blocks, "/us/usc/t26/s1: An entirely different rule about estates."),
    ).toEqual([]);
  });
});
