import { describe, expect, it } from "vitest";
import { diffBlocks } from "./change.ts";

const block = (id: string, text: string) => ({ id, text });

describe("diffBlocks", () => {
  it("ignores renumbering and whitespace", () => {
    const change = diffBlocks(
      [block("B1", "A  rule.")],
      [block("B1", "New."), block("B2", "A rule.")],
    );
    expect(change).toEqual({ added: [block("B1", "New.")], removed: [] });
  });

  it("reports an edited block as removed and added", () => {
    const change = diffBlocks([block("B1", "$600 or more")], [block("B1", "$2,000 or more")]);
    expect(change.removed).toHaveLength(1);
    expect(change.added).toHaveLength(1);
  });
});
