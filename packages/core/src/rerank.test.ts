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

  const linked: Library = {
    ...library,
    search: async () => [passage("/us/usc/t26/s1"), passage("/us/usc/t26/s2")],
    get: async (id) => ({
      under:
        id === "/us/usc/t26/s1"
          ? [{ ...passage("/us/usc/t26/s1/a"), cites: ["/us/usc/t26/s7/b"] }]
          : id === "/us/usc/t26/s7" || id === "/us/cfr/t26/s1.1-1"
            ? [passage(`${id}/a`)]
            : [],
      citedBy:
        id === "/us/usc/t26/s1"
          ? [{ id: "/us/cfr/t26/s1.1-1/c", path: [], tags: [], text: "" }]
          : [],
      citedByTotal: 0,
    }),
  };
  // Says yes to whatever passage is listed under an id ending in one of these.
  const liking = (scores: Record<string, number>): Decider => ({
    yes: async (input, questions) =>
      Object.fromEntries(
        Object.keys(questions).map((key) => {
          const text = input.split(`[${key}] \n`)[1]?.split("\n")[0] ?? "";
          return [key, scores[text] ?? 0.1];
        }),
      ),
  });

  it("follows what the best sections cite, and what cites them", async () => {
    const decider = liking({
      "/us/usc/t26/s1": 0.8,
      "/us/usc/t26/s7/a": 0.9,
      "/us/cfr/t26/s1.1-1/a": 0.7,
    });
    const found = await judged(linked, decider, { links: true }).search("q", { limit: 3 });
    expect(found.map((item) => item.id)).toEqual([
      "/us/usc/t26/s7/a",
      "/us/usc/t26/s1",
      "/us/cfr/t26/s1.1-1/a",
    ]);
  });

  it("keeps the first ordering when the linked sections cannot be read", async () => {
    const broken: Library = {
      ...linked,
      get: async () => {
        throw new Error("gone");
      },
    };
    const failed: unknown[] = [];
    const found = await judged(broken, liking({ "/us/usc/t26/s2": 0.9 }), {
      links: true,
      onError: (error) => failed.push(error),
    }).search("q", { limit: 2 });
    expect(found.map((item) => item.id)).toEqual(["/us/usc/t26/s2", "/us/usc/t26/s1"]);
    expect(failed).toHaveLength(1);
  });
});
