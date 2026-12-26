import type { Passage } from "@lecit/domain";
import type { Decider, Library } from "@lecit/ports";
import { describe, expect, it } from "vitest";
import { judged } from "./rerank.ts";

const passage = (id: string): Passage => ({
  id,
  doc: "d",
  path: [],
  text: id,
  tags: [],
  cites: [],
});

const library: Library = {
  put: async () => {},
  search: async (_, options) =>
    ["a", "b", "c"].slice(0, options?.limit ?? 10).map((id) => passage(id)),
  get: async (id) => ({
    under: id === "/s9" ? [passage("/s9/a")] : [],
    citedBy: [],
    citedByTotal: 0,
  }),
  sections: async () => [],
};

describe("judged search", () => {
  it("orders more candidates than asked for by how likely each answers", async () => {
    const decider: Decider = { yes: async () => ({ p0: 0.1, p1: 0.2, p2: 0.9 }) };
    const found = await judged(library, decider).search("q", { limit: 2 });
    expect(found.map((item) => item.id)).toEqual(["c", "b"]);
  });

  it("also considers what the outline leads to, though no word matched it", async () => {
    const outlined: Library = {
      ...library,
      sections: async () => [{ id: "/s9", path: ["Returns", "§ 9. Payments"] }],
    };
    const decider: Decider = {
      yes: async (input, questions) =>
        Object.fromEntries(
          Object.keys(questions).map((key) => [
            key,
            key.startsWith("h") || input.includes(`[${key}] \n/s9/a`) ? 0.9 : 0.1,
          ]),
        ),
    };
    const found = await judged(outlined, decider).search("q", { limit: 2 });
    expect(found.map((item) => item.id)).toEqual(["/s9/a", "a"]);
  });

  it("can leave the outline out, to measure what it adds", async () => {
    const outlined: Library = {
      ...library,
      sections: async () => {
        throw new Error("not to be read");
      },
    };
    const decider: Decider = { yes: async () => ({ p0: 0.1, p1: 0.2, p2: 0.9 }) };
    const failed: unknown[] = [];
    const found = await judged(outlined, decider, {
      outline: false,
      onError: (error) => failed.push(error),
    }).search("q", { limit: 1 });
    expect(found.map((item) => item.id)).toEqual(["c"]);
    expect(failed).toEqual([]);
  });

  it("keeps the word search order when the model cannot be reached", async () => {
    const failed: unknown[] = [];
    const decider: Decider = {
      yes: async () => {
        throw new Error("down");
      },
    };
    const found = await judged(library, decider, { onError: (error) => failed.push(error) }).search(
      "q",
    );
    expect(found.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(failed).toHaveLength(1);
  });
});
