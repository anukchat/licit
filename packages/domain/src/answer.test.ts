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
    const [checked] = verifyAnswer([claim("In 2024 the threshold was $5,000.", "B1", "B2")], [law]);
    expect(checked?.problems).toEqual([
      "2024 is not in the cited text.",
      "$5,000 is not in the cited text.",
    ]);
  });

  it("accepts a later year when the cited text applies to everything after a date", () => {
    const statute = claim("For payments made in 2026, the threshold is $2,000.", "B1", "B2");
    const [checked] = verifyAnswer([statute], [law]);
    expect(checked?.status).toBe("supported");
  });

  it("accepts the user's own amount beside one the source states", () => {
    const question = "I paid $1,500 for services. Do I file?";
    const [checked] = verifyAnswer(
      [claim("A payment of $1,500 is below the $2,000 threshold.", "B1")],
      [law],
      question,
    );
    expect(checked?.status).toBe("supported");
  });

  it("does not take the user's amount as evidence for itself", () => {
    const [checked] = verifyAnswer(
      [claim("The threshold is $1,500.", "B1")],
      [law],
      "Is the threshold $1,500?",
    );
    expect(checked?.problems).toEqual(["$1,500 is not in the cited text."]);
  });

  it("does not accept a longer amount as a shorter one", () => {
    const [checked] = verifyAnswer([claim("The threshold is $2.", "B1")], [law]);
    expect(checked?.status).toBe("unsupported");
  });
});
