import type { Passage } from "@lecit/domain";
import type { DocumentParser, Library } from "@lecit/ports";
import { describe, expect, it } from "vitest";
import { byAddress, libraryAmendments, provisionTools } from "./provisions.ts";
import { mapRecords } from "./testing.ts";

const passage = (id: string, text: string, more: Partial<Passage> = {}): Passage => ({
  id,
  doc: "d",
  path: ["§ 6041. Information at source"],
  text,
  tags: [],
  cites: [],
  ...more,
});

const found: Record<string, Passage> = {
  "/us/usc/t26/s6041": passage(
    "/us/usc/t26/s6041",
    "Payments of $2,000 or more <shall> be reported.",
  ),
  "/us/pl/119/21/s1": passage("/us/pl/119/21/s1", "Section 6041(a) is amended.", {
    applies: "shall apply to payments made after December 31, 2025.",
  }),
  "hr1#a": passage("hr1#a", "A bill.", { tags: ["proposed"] }),
};

const library: Library = {
  put: async () => {},
  search: async () => [],
  sections: async () => [],
  get: async (id) => ({
    ...(found[id] && { passage: found[id] }),
    under: [],
    citedBy: [],
    citedByTotal: 0,
  }),
};

const parser: DocumentParser = {
  parse: async ({ bytes }) =>
    [...new TextDecoder().decode(bytes).matchAll(/<p>(.*?)<\/p>/g)].map((match, i) => ({
      id: `B${i + 1}`,
      text: match[1] ?? "",
    })),
  annotate: async () => "",
};

const records = mapRecords();
const read = async (address: string) => {
  const tool = provisionTools({ library, records, parser }).find(
    (t) => t.name === "read_provision",
  );
  const context = { sessionId: "s", signal: new AbortController().signal };
  return (await tool?.execute({ address }, context))?.output ?? "";
};

describe("read_provision", () => {
  it("saves what was read as a source that can be cited, with a link to its publisher", async () => {
    const output = await read("/us/usc/t26/s6041");
    const id = /snapshotId "([^"]+)"/.exec(output)?.[1] ?? "";
    const snapshot = await records.snapshot(id);
    expect(snapshot?.layer).toBe("statute");
    expect(snapshot?.url).toBe(
      "https://uscode.house.gov/view.xhtml?req=granuleid:USC-prelim-title26-section6041",
    );
    expect(snapshot?.blocks[1]?.text).toContain("$2,000 or more &lt;shall&gt;");
    expect(output).toContain("B2: /us/usc/t26/s6041");
    expect(await read("/us/usc/t26/s6041")).toContain(id);
  });

  it("keeps with an amendment the words saying when it applies", async () => {
    const output = await read("/us/pl/119/21/s1");
    // One block, so that citing the amendment also cites when it applies.
    expect(output).toMatch(
      /B\d+: \/us\/pl\/119\/21\/s1: Section 6041\(a\) is amended\. It shall apply to payments made after December 31, 2025\./,
    );
  });

  it("does not let a bill be cited", async () => {
    const output = await read("hr1#a");
    expect(output).toContain("cannot be cited");
    expect(output).not.toContain("snapshotId");
  });
});

describe("byAddress", () => {
  it("finds the saved block for a citation that gives the address instead of the ids", async () => {
    const output = await read("/us/usc/t26/s6041");
    const snapshotId = /snapshotId "([^"]+)"/.exec(output)?.[1] ?? "";
    const cited = { snapshotId, blockIds: ["B2"] };
    for (const given of [
      { snapshotId: "us/usc/t26", blockIds: ["s6041"] },
      { snapshotId: "us/usc/t26", blockIds: ["/us/usc/t26/s6041"] },
      { snapshotId: "/us/usc/t26/s6041", blockIds: ["B2"] },
    ]) {
      expect(await byAddress(records, given)).toEqual(cited);
    }
  });

  it("leaves a citation alone when nothing read holds that address", async () => {
    const given = { snapshotId: "us/usc/t26", blockIds: ["s9999/k"] };
    expect(await byAddress(records, given)).toEqual(given);
  });
});

describe("libraryAmendments", () => {
  it("gives the enacted passages that amend an amount, not proposals", async () => {
    const asked: unknown[] = [];
    const amending = (text: string, tags: string[]) => passage("/us/pl/1/1/s1", text, { tags });
    const search: Library["search"] = async (...args) => {
      asked.push(args);
      return [
        amending("by striking $600 and inserting $2,000", ["amends"]),
        amending("by striking $600 and inserting $900", ["amends", "proposed"]),
        amending("by striking $6,000 and inserting $9,000", ["amends"]),
      ];
    };
    const found = await libraryAmendments({ ...library, search })("$600");
    expect(found.map((item) => item.text)).toEqual(["by striking $600 and inserting $2,000"]);
    expect(asked).toEqual([["$600", { tag: "amends", limit: 50 }]]);
  });
});
