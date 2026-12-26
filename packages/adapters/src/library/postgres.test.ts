import { describeLibrary } from "@lecit/ports/testing";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { openPostgresLibrary } from "./postgres.ts";

const url = process.env.DATABASE_URL;
if (url) {
  const library = openPostgresLibrary(url);
  describeLibrary("postgres", () => library);
  it("keeps word search indexed through every migration", async () => {
    await library;
    const client = new pg.Client(url);
    await client.connect();
    const { rows } = await client.query(
      "select indexdef from pg_indexes where tablename = 'passages' and indexdef like '%gin (words)%'",
    );
    await client.end();
    expect(rows).toHaveLength(1);
  });
  it("gives each section's words together", async () => {
    const root = `/us/usc/t99/s${Date.now()}`;
    const doc = `texts-${Date.now()}`;
    const part = (id: string, path: string[], text: string) => ({
      id,
      doc,
      path,
      text,
      tags: [],
      cites: [],
    });
    const stored = await library;
    await stored.put(doc, [
      part(`${root}/a`, ["Title", "§ 1. Tax", "(a)"], "First."),
      part(`${root}/b`, ["Title", "§ 1. Tax", "(b)"], "Second."),
    ]);
    const found = (await stored.texts()).filter((item) => item.doc === doc);
    await stored.put(doc, []);
    expect(found).toEqual([{ id: root, doc, title: "Title > § 1. Tax", text: "First.\nSecond." }]);
  });
  afterAll(async () => (await library).close());
} else {
  describe.skip("postgres library", () => it("needs DATABASE_URL", () => {}));
}
