import { describe, expect, it } from "vitest";
import { lostText, type Part, textOf } from "./document.ts";
import { nestNumbered } from "./numbering.ts";

const section = (...paragraphs: string[]): Part => ({
  kind: "section",
  id: "1.1",
  body: paragraphs.map((text) => ({ kind: "paragraph", body: [text] })),
});

const ids = (part: Part): string[] => [
  ...(part.label && part.id ? [part.id.replace("1.1", "")] : []),
  ...part.body.flatMap((item) => (typeof item === "string" ? [] : ids(item))),
];

function nest(...paragraphs: string[]) {
  const { tree, problems } = nestNumbered(section(...paragraphs));
  // Nesting must never change a word or its order.
  expect(lostText(tree, textOf(section(...paragraphs)))).toBeUndefined();
  return { ids: ids(tree), problems };
}

describe("nestNumbered", () => {
  it("nests letters, numbers, numerals and capitals", () => {
    const found = nest(
      "(a) A.",
      "(1) B.",
      "(i) C.",
      "(A) D.",
      "(B) E.",
      "(ii) F.",
      "(2) G.",
      "(b) H.",
    );
    expect(found).toEqual({
      ids: [
        "(a)",
        "(a)(1)",
        "(a)(1)(i)",
        "(a)(1)(i)(A)",
        "(a)(1)(i)(B)",
        "(a)(1)(ii)",
        "(a)(2)",
        "(b)",
      ],
      problems: [],
    });
  });

  it("splits levels that open in one paragraph", () => {
    const found = nest(
      "(a) General rule—(1) Required—(i) Payments. Text.",
      "(ii) More.",
      "(b)(1) Both.",
    );
    expect(found.ids).toEqual(["(a)", "(a)(1)", "(a)(1)(i)", "(a)(1)(ii)", "(b)", "(b)(1)"]);
  });

  it("tells the letter i from the numeral i by what follows", () => {
    expect(nest("(h) H.", "(1) One.", "(i) Letter.", "(j) J.").ids).toEqual([
      "(h)",
      "(h)(1)",
      "(i)",
      "(j)",
    ]);
    expect(nest("(h) H.", "(1) One.", "(i) Numeral.", "(ii) Two.").ids).toEqual([
      "(h)",
      "(h)(1)",
      "(h)(1)(i)",
      "(h)(1)(ii)",
    ]);
  });

  it("keeps unnumbered text with the paragraph above it", () => {
    const { tree } = nestNumbered(section("(a) Start.", "Carried on."));
    expect(textOf(tree.body[0] as Part)).toBe("(a) Start. Carried on.");
  });

  it("steps over a reserved range", () => {
    expect(nest("(a) A.", "(b)-(c) [Reserved]", "(d) D.").problems).toEqual([]);
    expect(nest("(a) through (c) [Reserved]", "(d) D.").problems).toEqual([]);
  });

  it("opens a level after a heading that ends in a full stop", () => {
    const found = nest("(a) Surviving spouse. (1) If eligible.", "(2) See (1) above.");
    expect(found).toEqual({ ids: ["(a)", "(a)(1)", "(a)(2)"], problems: [] });
  });

  it("lets a level restart under a deeper one, as italic levels do", () => {
    const found = nest(
      "(a) A.",
      "(1) B.",
      "(i) C.",
      "(ii) D.",
      "(a) E.",
      "(b) F.",
      "(2) G.",
      "(b) H.",
    );
    expect(found.ids.slice(4)).toEqual(["(a)(1)(ii)(a)", "(a)(1)(ii)(b)", "(a)(2)", "(b)"]);
    expect(found.problems).toEqual([]);
  });

  it("keeps every character of a range", () => {
    expect(nest("(a)–(a) [Reserved]", "(b)-(c) [Reserved]").problems).toEqual([]);
  });

  it("keeps numbering across tables and examples between paragraphs", () => {
    const tree = section("(a) A.", "(1) B.");
    tree.body.push(
      { kind: "example", body: [{ kind: "paragraph", body: ["Example. (i) Facts."] }] },
      { kind: "table", body: ["Total 1"] },
      { kind: "paragraph", body: ["(ii) Result."] },
      { kind: "paragraph", body: ["(2) C."] },
      { kind: "paragraph", body: ["(b) D."] },
    );
    const { tree: nested, problems } = nestNumbered(tree);
    expect(lostText(nested, textOf(tree))).toBeUndefined();
    expect(problems).toEqual([]);
    expect(ids(nested).slice(-2)).toEqual(["(a)(2)", "(b)"]);
  });

  it("reads a number that follows an example's title", () => {
    const found = nest(
      "(a) Examples.",
      "Example 1. Qualified interest. (i) Facts.",
      "(ii) Result.",
    );
    expect(found.problems).toEqual([]);
    expect(found.ids).toEqual(["(a)", "(a)(i)", "(a)(ii)"]);
  });

  it("reports a number that does not follow from the one before", () => {
    expect(nest("(a) A.", "(c) C.").problems).toEqual([{ id: "1.1(c)", problem: "skipped" }]);
    expect(nest("(a) A.", "(b) B.", "(b) Again.").problems).toEqual([
      { id: "1.1(b)", problem: "out of order" },
    ]);
  });
});
