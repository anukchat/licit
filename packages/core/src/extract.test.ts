import type { Draft } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import { extractPiece } from "./extract.ts";

const piece = { id: "s1", context: ["§ 1."], text: "Payors shall file. Banks are excluded." };
const rule = (quote: string): Draft => ({
  kind: "rule",
  facts: [{ quote, fields: {} }],
  noRule: [],
});

function extractor(...replies: Draft[]) {
  const asked: (string[] | undefined)[] = [];
  return {
    asked,
    async extract({ focus }: { focus?: string[] }) {
      asked.push(focus);
      return replies.shift() as Draft;
    },
  };
}

describe("extractPiece", () => {
  it("asks once when every sentence is accounted for", async () => {
    const model = extractor({
      ...rule("Payors shall file."),
      facts: [
        { quote: "Payors shall file.", fields: {} },
        { quote: "Banks are excluded.", fields: {} },
      ],
    });
    const found = await extractPiece(model, piece);
    expect(model.asked).toEqual([undefined]);
    expect(found.open).toEqual([]);
  });

  it("looks again at only the risky sentences that were missed", async () => {
    const model = extractor(rule("Payors shall file."), rule("Banks are excluded."));
    const found = await extractPiece(model, piece);
    expect(model.asked).toEqual([undefined, ["Banks are excluded."]]);
    expect(found.facts.map((fact) => fact.quote)).toEqual([
      "Payors shall file.",
      "Banks are excluded.",
    ]);
    expect(found.open).toEqual([]);
  });

  it("reports what is still missed after the second look", async () => {
    const model = extractor(rule("Payors shall file."), rule("Made up words."));
    const found = await extractPiece(model, piece);
    expect(found.open.map((item) => item.sentence)).toEqual(["Banks are excluded."]);
    expect(found.dropped).toHaveLength(1);
  });
});
