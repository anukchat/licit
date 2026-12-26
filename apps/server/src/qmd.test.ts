import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Library } from "@lecit/ports";
import { afterAll, describe, expect, it } from "vitest";
import { qmdLibrary, writeSections } from "./qmd.ts";

const made: string[] = [];
afterAll(async () => {
  await Promise.all(made.map((dir) => rm(dir, { recursive: true, force: true })));
});

const ours: Library = {
  put: async () => {},
  search: async () => [{ id: "/ours", doc: "d", path: [], text: "", tags: [], cites: [] }],
  get: async () => ({ under: [], citedBy: [], citedByTotal: 0 }),
  sections: async () => [],
};

describe("qmd as the search", () => {
  it("gives qmd one file a section, and finds the section again from its result", async () => {
    const dir = await mkdtemp(join(tmpdir(), "lecit-qmd-"));
    made.push(dir);
    const names = await writeSections(
      [
        { id: "/us/usc/t26/s1", doc: "usc26", title: "§ 1. Tax", text: "Tax is imposed." },
        { id: "/us/usc/t26/s2", doc: "usc26", title: "§ 2. Terms", text: "Terms." },
      ],
      dir,
    );
    expect(await readFile(join(dir, "s1.md"), "utf8")).toBe("# § 2. Terms\n\nTerms.\n");
    const asked: object[] = [];
    const store = {
      search: async (options: object) => {
        asked.push(options);
        return [{ file: "qmd://law/s1.md", bestChunk: "Terms." }];
      },
    };
    const found = await qmdLibrary(ours, store, names, { rerank: false }).search("terms", {
      limit: 60,
    });
    expect(found).toEqual([
      {
        id: "/us/usc/t26/s2",
        doc: "usc26",
        path: ["§ 2. Terms"],
        text: "Terms.",
        tags: [],
        cites: [],
      },
    ]);
    expect(asked).toEqual([{ query: "terms", limit: 60, candidateLimit: 60, rerank: false }]);
  });

  it("leaves a search by tag or address to our own library", async () => {
    const store = { search: async () => [] };
    const found = await qmdLibrary(ours, store, [], { rerank: true }).search("q", { tag: "duty" });
    expect(found.map((item) => item.id)).toEqual(["/ours"]);
  });
});
