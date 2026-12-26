import { describe, expect, it } from "vitest";
import type { Part } from "./document.ts";
import { pieces, within } from "./pieces.ts";

const tree: Part = {
  kind: "document",
  body: [
    {
      kind: "section",
      id: "s1",
      label: "§ 1.",
      heading: "Returns",
      body: [
        {
          kind: "subsection",
          id: "s1/a",
          label: "(a)",
          body: [
            "A payor shall report—",
            { kind: "paragraph", id: "s1/a/1", label: "(1)", body: ["rent; and"] },
            { kind: "paragraph", label: "(2)", body: ["wages."] },
            "This applies yearly.",
          ],
        },
      ],
    },
  ],
};

describe("pieces", () => {
  it("gives each passage its headings and the words that lead into it", () => {
    expect(pieces(tree)).toEqual([
      { id: "s1/a", context: ["§ 1. Returns"], text: "A payor shall report—" },
      { id: "s1/a/1", context: ["§ 1. Returns", "(a) A payor shall report—"], text: "rent; and" },
      { id: "s1/a", context: ["§ 1. Returns", "(a) A payor shall report—"], text: "wages." },
      { id: "s1/a", context: ["§ 1. Returns"], text: "This applies yearly." },
    ]);
  });
});

describe("context", () => {
  it("repeats a parent's words only when they lead into what follows", () => {
    const parent: Part = {
      kind: "paragraph",
      label: "(a)",
      body: ["A long rule that stands on its own.", { kind: "paragraph", body: ["Child."] }],
    };
    expect(pieces(parent).at(-1)?.context).toEqual(["(a)"]);
  });
});

describe("within", () => {
  it("takes a section and what is under it, not its neighbours", () => {
    expect(within("/s6041", "/s6041")).toBe(true);
    expect(within("/s6041/a", "/s6041")).toBe(true);
    expect(within("1.6041-1(a)", "1.6041-1")).toBe(true);
    expect(within("/s6041A", "/s6041")).toBe(false);
    expect(within("1.6041-10", "1.6041-1")).toBe(false);
  });
});
