import type { Passage } from "@lecit/domain";
import { beforeAll, describe, expect, it } from "vitest";
import type { Library } from "../library.ts";

export function describeLibrary(name: string, open: () => Promise<Library>): void {
  const run = crypto.randomUUID().slice(0, 8);
  const root = `/test/${run}`;
  const passage = (id: string, text: string, more: Partial<Passage> = {}): Passage => ({
    id: `${root}${id}`,
    doc: `law-${run}`,
    path: ["Information at source"],
    text,
    tags: [],
    cites: [],
    ...more,
  });

  describe(`${name} library`, () => {
    let library: Library;
    beforeAll(async () => {
      library = await open();
      await library.put(`law-${run}`, [
        passage("/s1/a", "Persons paying $2,000 or more shall file returns.", { tags: ["duty"] }),
        passage("/s1/b", "Collections of foreign items."),
        passage("/s10", "Unrelated brokers."),
        passage("/b1", "Persons paying $2,000 or more shall file returns.", { tags: ["proposed"] }),
      ]);
      await library.put(`reg-${run}`, [
        passage("/r1", "A return is required for $600 or more.", {
          doc: `reg-${run}`,
          path: ["Return of information as to payments"],
          cites: [`${root}/s1/a`],
        }),
      ]);
    });

    const ids = async (query: string, options = {}) =>
      (await library.search(query, { under: root, ...options })).map((p) =>
        p.id.slice(root.length),
      );

    it("finds words whatever their ending, by heading too, and figures with their sign", async () => {
      expect(await ids("persons file return")).toContain("/s1/a");
      expect(await ids("information as to payments")).toContain("/r1");
      expect(await ids("$600")).toEqual(["/r1"]);
    });

    it("still finds something when not every word is there", async () => {
      expect(await ids("foreign zebra")).toEqual(["/s1/b"]);
    });

    it("puts law before proposals, and more of the words before fewer", async () => {
      expect((await ids("persons file returns")).slice(0, 2)).toEqual(["/s1/a", "/b1"]);
      expect((await ids("collections foreign persons zebra"))[0]).toBe("/s1/b");
    });

    it("goes on to partial matches when few passages hold every word", async () => {
      // Only the regulation holds all three words; the statute holds one.
      const found = await ids("return required $600");
      expect(found[0]).toBe("/r1");
      expect(found).toContain("/s1/a");
      expect(new Set(found).size).toBe(found.length);
    });

    it("finds words inside typographic quotes and dashes, whatever the database's locale", async () => {
      const found = () => ids("$700 tonnage payer", { under: `${root}/q` });
      await library.put(`typo-${run}`, [
        passage(
          "/q",
          "Payers\u2014by striking \u201c$700\u201d\u2014of the payer\u2019s\u00a0tonnage.",
          {
            doc: `typo-${run}`,
          },
        ),
      ]);
      expect(await ids("$700", { under: `${root}/q` })).toEqual(["/q"]);
      expect(await found()).toEqual(["/q"]);
      await library.put(`typo-${run}`, []);
    });

    it("lists sections once each, with the headings that lead to them", async () => {
      const at = `/us/usc/t99/s${run}`;
      const headings = ["Title 99", "Returns", `§ ${run}. Payments`];
      await library.put(`code-${run}`, [
        {
          ...passage("", "Pay.", { doc: `code-${run}` }),
          id: `${at}/a`,
          path: [...headings, "(a) In general"],
        },
        {
          ...passage("", "More.", { doc: `code-${run}` }),
          id: `${at}/b`,
          path: [...headings, "(b) More"],
        },
      ]);
      const found = (await library.sections()).filter((section) => section.id.includes(run));
      expect(found).toEqual([{ id: at, path: headings }]);
      await library.put(`code-${run}`, []);
    });

    it("narrows by tag", async () => {
      expect(await ids("returns", { tag: "duty" })).toEqual(["/s1/a"]);
    });

    it("reads an address with what is under it and who cites it", async () => {
      const found = await library.get(`${root}/s1`);
      expect(found.passage).toBeUndefined();
      expect(found.under.map((p) => p.id)).toEqual([`${root}/s1/a`, `${root}/s1/b`]);
      expect(found.citedBy).toEqual([
        {
          id: `${root}/r1`,
          path: ["Return of information as to payments"],
          tags: [],
          text: "A return is required for $600 or more.",
        },
      ]);
      expect(found.citedByTotal).toBe(1);
    });

    it("lists what amends a provision before what only mentions it, proposals last", async () => {
      const citing = (id: string, tags: string[]) =>
        passage(id, "Words.", { doc: `more-${run}`, cites: [`${root}/s1/b`], tags });
      await library.put(`more-${run}`, [
        citing("/c1", []),
        citing("/c2", ["amends", "proposed"]),
        { ...citing("/c3", ["amends"]), applies: "after December 31, 2025." },
      ]);
      const found = await library.get(`${root}/s1/b`);
      expect(found.citedBy.map((c) => c.id.slice(root.length))).toEqual(["/c3", "/c1", "/c2"]);
      expect(found.citedByTotal).toBe(3);
      expect(found.citedBy[0]).toMatchObject({
        text: "Words.",
        applies: "after December 31, 2025.",
      });
      await library.put(`more-${run}`, []);
    });

    it("replaces a document put again", async () => {
      await library.put(`reg-${run}`, []);
      expect((await library.get(`${root}/s1`)).citedByTotal).toBe(0);
    });
  });
}
