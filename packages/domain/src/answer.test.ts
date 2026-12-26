import { describe, expect, it } from "vitest";
import { verifyAnswer } from "./answer.ts";
import type { Snapshot } from "./source.ts";

const law: Snapshot = {
  id: "law@1",
  sourceId: "law",
  title: "Public Law 119-21",
  url: "https://example.test/law",
  layer: "statute",
  fetchedAt: "2026-12-26T00:00:00.000Z",
  hash: "abc",
  blocks: [
    { id: "B1", text: "Section 6041(a) is amended by striking ``$600'' and inserting ``$2,000''." },
    { id: "B2", text: "The amendments apply to payments made after December 31, 2025." },
  ],
};

const claim = (text: string, ...blockIds: string[]) => ({
  text,
  citations: [{ snapshotId: "law@1", blockIds }],
});

describe("verifyAnswer", () => {
  it("copies quote text from the cited blocks", () => {
    const [checked] = verifyAnswer([claim("The threshold is $2,000.", "B1")], [law]);
    expect(checked?.status).toBe("supported");
    expect(checked?.quotes).toEqual([
      { snapshotId: "law@1", blockId: "B1", text: law.blocks[0]?.text },
    ]);
  });

  it("rejects a claim without a citation", () => {
    const [checked] = verifyAnswer([{ text: "Trust me.", citations: [] }], [law]);
    expect(checked).toMatchObject({ status: "unsupported", problems: ["No citation."] });
  });

  it("rejects a block id that does not exist", () => {
    const [checked] = verifyAnswer([claim("The threshold rose.", "B9")], [law]);
    expect(checked?.problems).toEqual(["A passage it points to could not be found in the source."]);
  });

  it("rejects an amount or year the cited text does not contain", () => {
    const [checked] = verifyAnswer(
      [claim("From 2027 the threshold is $5,000.", "B1", "B2")],
      [law],
    );
    expect(checked?.problems).toEqual([
      "2027 is not in the cited text.",
      "$5,000 is not in the cited text.",
    ]);
  });

  it("does not accept a longer amount as a shorter one", () => {
    const [checked] = verifyAnswer([claim("The threshold is $2.", "B1")], [law]);
    expect(checked?.status).toBe("unsupported");
  });
});
