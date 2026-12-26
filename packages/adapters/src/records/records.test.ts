import { describeRecords } from "@lecit/ports/testing";
import { afterAll } from "vitest";
import { memoryRecords } from "./memory.ts";
import { openPostgresRecords } from "./postgres.ts";

const memory = memoryRecords();
describeRecords("memory", async () => memory);

const url = process.env.DATABASE_URL;
if (url) {
  const postgres = openPostgresRecords(url);
  describeRecords("postgres", () => postgres);
  afterAll(async () => (await postgres).close());
}
