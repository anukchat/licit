import type { Passage } from "@lecit/domain";
import type { Embedder } from "@lecit/ports";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openPostgresLibrary } from "./postgres.ts";

// Stands in for the model: words that mean the same land on the same axis.
const MEANINGS = [/landlord|lessor/i, /gift|donation/i, /ship|vessel/i];
const read: string[] = [];
const embedder: Embedder = {
  name: "fake",
  embed: async (texts) => {
    read.push(...texts);
    return texts.map((text) =>
      Float32Array.from(MEANINGS, (meaning) => (meaning.test(text) ? 1 : 0)),
    );
  },
};

const url = process.env.DATABASE_URL;
describe.skipIf(!url)("search by meaning", () => {
  const run = crypto.randomUUID().slice(0, 8);
  const root = `/test/${run}`;
  const passage = (doc: string, id: string, text: string, tags: string[] = []): Passage => ({
    id: `${root}${id}`,
    doc: `${doc}-${run}`,
    path: ["Title"],
    text,
    tags,
    cites: [],
  });
  const open: { close(): Promise<void> }[] = [];
  const library = async (options = {}) => {
    const opened = await openPostgresLibrary(url ?? "", options);
    open.push(opened);
    return opened;
  };
  let meaning: Awaited<ReturnType<typeof library>>;
  const ids = async (from: typeof meaning, query: string, options = {}) =>
    (await from.search(query, { under: root, ...options })).map((p) => p.id.slice(root.length));

  beforeAll(async () => {
    meaning = await library({ embedder });
    await meaning.put(`law-${run}`, [
      passage("law", "/s1", "Sums owed to a lessor."),
      passage("law", "/s2", "A donation is excluded.", ["duty"]),
    ]);
  });
  afterAll(async () => {
    await Promise.all(open.map((item) => item.close()));
  });

  it("finds a passage that shares no word with the question", async () => {
    expect((await ids(meaning, "my landlord"))[0]).toBe("/s1");
    expect(await ids(await library(), "my landlord")).toEqual([]);
  });

  it("keeps to the tag and address asked for", async () => {
    expect(await ids(meaning, "gift", { tag: "duty" })).toEqual(["/s2"]);
    expect(await ids(meaning, "landlord", { tag: "duty" })).toEqual([]);
    expect(await ids(meaning, "gift", { under: `${root}/s2` })).toEqual(["/s2"]);
    expect(await ids(meaning, "gift", { under: `${root}/s1` })).toEqual([]);
  });

  it("indexes what was loaded without a model, and sees what another process stored", async () => {
    const plain = await library();
    await plain.put(`late-${run}`, [passage("late", "/s3", `Each vessel pays ${run}.`)]);
    expect((await ids(meaning, "ship"))[0]).not.toBe("/s3");
    const indexer = await library({ embedder });
    expect(await indexer.index()).toBeGreaterThan(0);
    expect((await ids(meaning, "ship"))[0]).toBe("/s3");
    // Other suites share the database, so only this run's passage is counted.
    await indexer.index();
    expect(read.filter((text) => text.includes(`vessel pays ${run}`))).toHaveLength(1);
  });

  it("drops the meanings of a document put again", async () => {
    await meaning.put(`law-${run}`, []);
    expect(await ids(meaning, "my landlord")).not.toContain("/s1");
  });
});
