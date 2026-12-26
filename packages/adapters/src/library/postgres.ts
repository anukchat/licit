import type { Passage } from "@lecit/domain";
import type { Library } from "@lecit/ports";
import { and, asc, eq, like, or, type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrateAlone } from "../records/migrate.ts";
import { citations, passages } from "../records/schema.ts";

const BATCH = 1000;
const CITED_BY = 40;
const UNDER = 500;

function batches<T>(rows: T[]): T[][] {
  return Array.from({ length: Math.ceil(rows.length / BATCH) }, (_, i) =>
    rows.slice(i * BATCH, (i + 1) * BATCH),
  );
}

/** The address itself or anything below it. */
function within(column: typeof passages.id | typeof citations.target, id: string): SQL {
  const below = `${id.replace(/[\\%_]/g, "\\$&")}/%`;
  return or(eq(column, id), like(column, below)) as SQL;
}

export async function openPostgresLibrary(
  url: string,
): Promise<Library & { close(): Promise<void> }> {
  const db = drizzle(url);
  await migrateAlone(db);

  async function complete(rows: (typeof passages.$inferSelect)[]): Promise<Passage[]> {
    if (!rows.length) return [];
    const cited = await db
      .select()
      .from(citations)
      .where(sql`${citations.source} in ${rows.map((row) => row.id)}`);
    return rows.map(({ id, doc, path, text, tags, applies }) => {
      const cites = cited.filter((c) => c.source === id && c.doc === doc).map((c) => c.target);
      return { id, doc, path, text, tags, cites, ...(applies && { applies }) };
    });
  }

  return {
    async put(doc, found) {
      await db.transaction(async (tx) => {
        await tx.delete(passages).where(eq(passages.doc, doc));
        await tx.delete(citations).where(eq(citations.doc, doc));
        const rows = found.map(({ cites, path, ...passage }, seq) => ({
          ...passage,
          doc,
          seq,
          path,
          heading: path.join(" "),
        }));
        for (const batch of batches(rows)) await tx.insert(passages).values(batch);
        const links = found.flatMap((p) =>
          p.cites.map((target) => ({ source: p.id, doc, target })),
        );
        for (const batch of batches(links)) await tx.insert(citations).values(batch);
      });
    },

    async search(query, { tag, under, limit = 10 } = {}) {
      const all = sql`plainto_tsquery('english', ${query})`;
      const some = sql`replace(plainto_tsquery('english', ${query})::text, '&', '|')::tsquery`;
      // How many of the words asked for a passage holds.
      const matched = sql`(select count(*) from unnest(tsvector_to_array(to_tsvector('english', ${query}))) as word
        where ${passages.words} @@ quote_literal(word)::tsquery)`;
      const match = (terms: SQL) =>
        db
          .select()
          .from(passages)
          .where(
            and(
              sql`${passages.words} @@ ${terms}`,
              tag ? sql`${tag} = any(${passages.tags})` : undefined,
              under ? within(passages.id, under) : undefined,
            ),
          )
          .orderBy(
            sql`${matched} desc`,
            sql`'proposed' = any(${passages.tags})`,
            sql`ts_rank_cd(${passages.words}, ${terms}, 1) desc`,
            asc(passages.id),
          )
          .limit(limit);
      // Passages with every word come first; the rest of the places go to those with some.
      const exact = await match(all);
      if (exact.length >= limit) return complete(exact);
      const key = (row: { id: string; doc: string }) => `${row.doc} ${row.id}`;
      const taken = new Set(exact.map(key));
      const partial = (await match(some)).filter((row) => !taken.has(key(row)));
      return complete([...exact, ...partial].slice(0, limit));
    },

    async get(id) {
      const rows = await db
        .select()
        .from(passages)
        .where(within(passages.id, id))
        .orderBy(asc(passages.doc), asc(passages.seq))
        .limit(UNDER);
      const found = await complete(rows);
      const passage = found.find((item) => item.id === id);
      const linking = within(citations.target, id);
      const [count] = await db
        .select({ total: sql<number>`count(distinct ${citations.source})::int` })
        .from(citations)
        .where(linking);
      // What changes a provision matters most to someone reading it.
      const citedBy = await db
        .select({
          id: passages.id,
          path: passages.path,
          tags: passages.tags,
          text: passages.text,
          applies: passages.applies,
        })
        .from(passages)
        .where(
          sql`(${passages.id}, ${passages.doc}) in (${db
            .select({ source: citations.source, doc: citations.doc })
            .from(citations)
            .where(linking)})`,
        )
        .orderBy(
          sql`'proposed' = any(${passages.tags})`,
          sql`'amends' = any(${passages.tags}) desc`,
          asc(passages.id),
        )
        .limit(CITED_BY);
      return {
        ...(passage && { passage }),
        under: found.filter((item) => item !== passage),
        citedBy: citedBy.map(({ applies, ...item }) => ({ ...item, ...(applies && { applies }) })),
        citedByTotal: count?.total ?? 0,
      };
    },

    close: () => db.$client.end(),
  };
}
