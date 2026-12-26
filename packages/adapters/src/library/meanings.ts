import { chunks, within } from "@lecit/domain";
import type { Embedder } from "@lecit/ports";
import { eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { passages, vectors } from "../records/schema.ts";

const BATCH = 16;

type Read = { id: string; path: string[]; text: string };
type Held = { stamp: string; rows: { id: string; doc: string; vector: Float32Array }[] };

const floats = (bytes: Uint8Array) => new Float32Array(new Uint8Array(bytes).buffer);

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] ?? 0) * (b[i] ?? 0);
  return sum;
}

/** Sections' meanings, kept in Postgres and compared one by one in memory. */
export function meanings(db: NodePgDatabase, embedder: Embedder) {
  const ours = eq(vectors.model, embedder.name);
  let held: Held = { stamp: "", rows: [] };

  async function load() {
    const [now] = await db
      .select({ stamp: sql<string>`count(*) || ':' || coalesce(max(${vectors.seq}), 0)` })
      .from(vectors)
      .where(ours);
    const stamp = now?.stamp ?? "";
    if (stamp !== held.stamp) {
      const rows = await db.select().from(vectors).where(ours);
      held = { stamp, rows: rows.map((row) => ({ ...row, vector: floats(row.vector) })) };
    }
    return held.rows;
  }

  return {
    async read(doc: string, found: Read[]) {
      const read = chunks(found);
      const rows: (typeof vectors.$inferInsert)[] = [];
      for (let i = 0; i < read.length; i += BATCH) {
        const batch = read.slice(i, i + BATCH);
        const made = await embedder.embed(
          batch.map((chunk) => chunk.text),
          "passage",
        );
        rows.push(
          ...batch.map(({ id }, j) => {
            const vector = new Uint8Array(Float32Array.from(made[j] ?? []).buffer);
            return { model: embedder.name, doc, id, vector };
          }),
        );
      }
      return rows;
    },

    async unread() {
      const rows = await db
        .selectDistinct({ doc: passages.doc })
        .from(passages)
        .where(sql`${passages.doc} not in (select ${vectors.doc} from ${vectors} where ${ours})`);
      return rows.map((row) => row.doc);
    },

    async search(query: string, under: string | undefined, limit: number) {
      const [asked] = await embedder.embed([query], "query");
      if (!asked) return [];
      return (await load())
        .filter((row) => !under || within(row.id, under))
        .map((row) => ({ id: row.id, doc: row.doc, score: dot(asked, row.vector) }))
        .filter((row) => row.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
    },
  };
}
