import { describe, expect, it } from "vitest";
import { searchBlocks } from "./search.ts";

const blocks = [
  { id: "B1", text: "Returns are due on January 31." },
  { id: "B2", text: "The threshold for nonemployee compensation is $2,000." },
  { id: "B3", text: "The threshold applies per payee." },
];

describe("searchBlocks", () => {
  it("ranks blocks by how many query words they hold, rare words first", () => {
    const found = searchBlocks(blocks, "nonemployee threshold", 2);
    expect(found.map((block) => block.id)).toEqual(["B2", "B3"]);
  });

  it("finds amounts and returns nothing for unknown words", () => {
    expect(searchBlocks(blocks, "$2,000", 5).map((block) => block.id)).toEqual(["B2"]);
    expect(searchBlocks(blocks, "zebra", 5)).toEqual([]);
  });
});
