import type { Answer, Snapshot } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import { asText, liveLink, passages } from "./citations.ts";

const quote = (blockId: string, text = "A rule.") => ({ snapshotId: "law@1", blockId, text });
const claim = (text: string, blocks: string[]) => ({
  text,
  status: "supported" as const,
  problems: [],
  citations: [],
  quotes: blocks.map((id) => quote(id)),
});
const answer: Answer = {
  matterId: "m1",
  createdAt: "2026-01-01T00:00:00.000Z",
  claims: [claim("First.", ["B2"]), claim("Second.", ["B1", "B2"])],
};
const law: Snapshot = {
  id: "law@1",
  sourceId: "law",
  title: "Law",
  url: "https://example.test/law",
  layer: "statute",
  fetchedAt: answer.createdAt,
  hash: "1",
  blocks: [],
};

describe("citations", () => {
  it("numbers each passage once, in the order the answer first uses it", () => {
    expect(passages(answer).map((item) => [item.number, item.quote.blockId])).toEqual([
      [1, "B2"],
      [2, "B1"],
    ]);
  });

  it("links to the live page with the passage's first and last words to highlight", () => {
    const long =
      "one two three four five six seven eight nine ten eleven twelve thirteen, self-made";
    expect(liveLink(law, long)).toBe(
      "https://example.test/law#:~:text=one%20two%20three%20four%20five,ten%20eleven%20twelve%20thirteen%2C%20self%2Dmade",
    );
    expect(liveLink({ ...law, webUrl: "https://example.test/read" }, "A rule.")).toBe(
      "https://example.test/read#:~:text=A%20rule.",
    );
  });

  it("copies the answer with numbered sources", () => {
    expect(asText(answer, [law])).toContain("First. [1]\nSecond. [2][1]\n\n[1] Law");
  });
});
