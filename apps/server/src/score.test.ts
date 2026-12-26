import type { Answer } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import { score } from "./score.ts";

const expected = { question: "q", mustState: ["$2,000"], mustCite: ["law"] };

const answer = (text: string, status: "supported" | "unsupported", source = "law"): Answer => ({
  matterId: "m",
  createdAt: "2026-01-01T00:00:00.000Z",
  claims: [
    {
      text,
      status,
      problems: [],
      citations: [],
      quotes: [{ snapshotId: `${source}@1`, blockId: "B1", text }],
    },
  ],
});

describe("score", () => {
  it("passes a supported answer with the figure and the source", () => {
    expect(score(expected, answer("It is $2,000.", "supported"))).toEqual([]);
  });

  it("lists everything that is wrong", () => {
    expect(score(expected, answer("It is $600.", "unsupported", "blog"))).toEqual([
      "Does not state $2,000.",
      "Cites none of law.",
      "1 unsupported claim(s).",
    ]);
    expect(score(expected, undefined)).toEqual(["No answer."]);
  });
});
