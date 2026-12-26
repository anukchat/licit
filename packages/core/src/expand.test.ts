import type { Passage } from "@lecit/domain";
import type { Library } from "@lecit/ports";
import { describe, expect, it } from "vitest";
import { expanded } from "./expand.ts";

const passage = (id: string): Passage => ({
  id,
  doc: "d",
  path: [],
  text: id,
  tags: [],
  cites: [],
});

const held: Record<string, string[]> = {
  "hiring a nanny": ["a", "b", "c"],
  "domestic service employment taxes": ["z", "a"],
};

const library: Library = {
  put: async () => {},
  search: async (query, options) =>
    (held[query] ?? []).slice(0, options?.limit ?? 10).map((id) => passage(id)),
  get: async () => ({ under: [], citedBy: [], citedByTotal: 0 }),
  sections: async () => [],
};

const ids = async (found: Promise<Passage[]>) => (await found).map((item) => item.id);

describe("expanded search", () => {
  const rewriter = { terms: async () => "domestic service employment taxes" };

  it("also finds what the law's own words for the question lead to", async () => {
    const search = expanded(library, rewriter).search("hiring a nanny", { limit: 3 });
    expect(await ids(search)).toEqual(["a", "z", "b"]);
  });

  it("asks once for a question it is given again", async () => {
    let asked = 0;
    const counting = expanded(library, {
      terms: async () => {
        asked++;
        return "domestic service employment taxes";
      },
    });
    await counting.search("hiring a nanny");
    await counting.search("hiring a nanny", { limit: 60 });
    expect(asked).toBe(1);
  });

  it("searches the question as asked when the model cannot be reached", async () => {
    const failed: unknown[] = [];
    let down = true;
    const flaky = expanded(
      library,
      {
        terms: async () => {
          if (down) throw new Error("down");
          return "domestic service employment taxes";
        },
      },
      (error) => failed.push(error),
    );
    expect(await ids(flaky.search("hiring a nanny"))).toEqual(["a", "b", "c"]);
    down = false;
    expect(await ids(flaky.search("hiring a nanny"))).toEqual(["a", "z", "b", "c"]);
    expect(failed).toHaveLength(1);
  });
});
