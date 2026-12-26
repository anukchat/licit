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

  it("addresses sections whose numbers hold brackets", () => {
    const tree: Part = {
      kind: "paragraph",
      id: "301.6103(h)(2)-1(b)(ii)",
      body: ["Words."],
    };
    expect(passages(tree, { doc: "d", title: "26" })[0]?.id).toBe(
      "/us/cfr/t26/s301.6103(h)(2)-1/b/ii",
    );
  });

  it("follows a law's own statement of which code its bare section numbers mean", () => {
    const amend = (id: string): Part => ({
      kind: "section",
      id,
      body: ["Section 6041(a) is amended."],
    });
    const tree: Part = {
      kind: "pLaw",
      body: [
        {
          kind: "title",
          id: "/pl/t7",
          body: [
            {
              kind: "section",
              id: "/pl/s1",
              body: [
                "Whenever in this title an amendment is expressed in terms of a section, the reference shall be considered to be made to a section or other provision of the Internal Revenue Code of 1986.",
              ],
            },
            amend("/pl/s2"),
          ],
        },
        { kind: "title", id: "/pl/t8", body: [amend("/pl/s3")] },
      ],
    };
    const cites = Object.fromEntries(passages(tree, { doc: "d" }).map((p) => [p.id, p.cites]));
    expect(cites["/pl/s2"]).toEqual(["/us/usc/t26/s6041/a"]);
    expect(cites["/pl/s3"]).toEqual([]);
  });

  it("addresses headed parts of a page that has no ids", () => {
    const tree: Part = {
      kind: "document",
      body: [
        { kind: "section", heading: "What’s New", body: ["The threshold rose."] },
        { kind: "section", heading: "What’s New", body: ["Again."] },
      ],
    };
    expect(passages(tree, { doc: "page" }).map((p) => p.id)).toEqual([
      "page#what-s-new",
      "page#what-s-new-2",
    ]);
  });

  it("marks what changes other law", () => {
    const tree: Part = { kind: "section", id: "/s", body: ["Section 6041(a) is amended."] };
    expect(passages(tree, { doc: "d" })[0]?.tags).toContain("amends");
  });

  it("keeps with an amendment the date from which it applies", () => {
    const part = (id: string, text: string): Part => ({ kind: "subsection", id, body: [text] });
    const tree: Part = {
      kind: "section",
      id: "/pl/s1",
      body: [
        part("/pl/s1/a", "Section 6041(a) is amended by striking “$600”."),
        part(
          "/pl/s1/b",
          "The amendments made by this section shall apply with respect to payments made after December 31, 2025.",
        ),
      ],
    };
    const found = passages(tree, { doc: "d" });
    expect(found[0]?.applies).toBe(
      "shall apply with respect to payments made after December 31, 2025.",
    );
    expect(found[1]?.applies).toBeUndefined();
  });

  it("marks what is only proposed", () => {
    const tree: Part = { kind: "section", id: "H1", body: ["Words."] };
    expect(passages(tree, { doc: "hr1", proposed: true })[0]?.tags).toEqual(["proposed"]);
  });

  it("keeps passages with no address of their own apart, by document", () => {
    const tree: Part = { kind: "document", body: [{ kind: "p", id: "H1", body: ["Words."] }] };
    expect(passages(tree, { doc: "hr1" }).map((p) => p.id)).toEqual(["hr1#H1"]);
  });
});
