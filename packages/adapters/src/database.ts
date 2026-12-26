import { PGlite } from "@electric-sql/pglite";

const EMBEDDED = "pglite:";

/** A Postgres URL, or an in-process Postgres that one process owns. */
export type Database = string | PGlite;

export async function openDatabase(url: string): Promise<Database> {
  if (!url.startsWith(EMBEDDED)) return url;
  return PGlite.create(url.slice(EMBEDDED.length));
}
