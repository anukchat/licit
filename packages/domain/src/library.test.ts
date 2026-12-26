import { describe, expect, it } from "vitest";
import type { Part } from "./document.ts";
import { passages } from "./library.ts";

describe("passages", () => {
  it("gives each provision an address, its headings, what it cites and what it is about", () => {
    const tree: Part = {
      kind: "section",
      id: "/us/usc/t26/s6041",
      label: "§ 6041.",
      heading: "Information at source",
      body: [
        {
          kind: "subsection",
          id: "/us/usc/t26/s6041/a",
          label: "(a)",
          heading: "Threshold",
          cites: ["/us/usc/t26/s6042"],
          body: ["Payors shall report $2,000 or more.", "See section 6042."],
        },
      ],
    };
    expect(passages(tree, { doc: "usc26" })).toEqual([
      {
        id: "/us/usc/t26/s6041/a",
        doc: "usc26",
        path: ["§ 6041. Information at source", "(a) Threshold"],
        text: "Payors shall report $2,000 or more.\nSee section 6042.",
        tags: ["amount", "citation", "duty"],
        cites: ["/us/usc/t26/s6042"],
      },
    ]);
  });

  it("addresses a regulation by its title, section and levels, and reads citations from words", () => {
    const tree: Part = {
      kind: "section",
      id: "§ 1.6041-1",
      body: [
        { kind: "paragraph", id: "1.6041-1(a)(2)", body: ["The term “payment” means money."] },
        { kind: "paragraph", id: "1.6041-1(b)", body: ["As in section 6041(a)."] },
      ],
    };
    const found = passages(tree, { doc: "cfr26", title: "26", section: "/us/usc/t26" });
    expect(found.map((p) => p.id)).toEqual([
      "/us/cfr/t26/s1.6041-1/a/2",
      "/us/cfr/t26/s1.6041-1/b",
    ]);
    expect(found[0]?.tags).toEqual(["definition"]);
    expect(found[1]?.cites).toEqual(["/us/usc/t26/s6041/a"]);
  });

  it("shows the words that lead into a list item with it", () => {
    const tree: Part = {
      kind: "section",
      id: "/s1",
      heading: "Exceptions",
      body: [
        "No return is needed for—",
        { kind: "paragraph", id: "/s1/1", label: "(1)", body: ["a corporation."] },
      ],
    };
    expect(passages(tree, { doc: "d" })[1]?.path).toEqual([
      "Exceptions",
      "No return is needed for—",
      "(1)",
    ]);
  });

  it("keeps passages with no address of their own apart, by document", () => {
    const tree: Part = { kind: "document", body: [{ kind: "p", id: "H1", body: ["Words."] }] };
    expect(passages(tree, { doc: "hr1" }).map((p) => p.id)).toEqual(["hr1#H1"]);
  });
});
