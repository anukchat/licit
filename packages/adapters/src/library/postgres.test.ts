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
  afterAll(async () => (await library).close());
} else {
  describe.skip("postgres library", () => it("needs DATABASE_URL", () => {}));
}
