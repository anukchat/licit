import { chunks, interleave, type Passage, sectionOf } from "@lecit/domain";
import type { Embedder, Library, Search } from "@lecit/ports";
import { and, asc, eq, like, or, type SQL, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrateAlone } from "../records/migrate.ts";
import { citations, passages, vectors } from "../records/schema.ts";
import { meanings } from "./meanings.ts";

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

export type PostgresLibrary = Library & {
  /** Reads for meaning what was stored without a model; says how many documents. */
  index(): Promise<number>;
  /** Every section held, with all its words, for another search engine to index. */
  texts(): Promise<{ id: string; doc: string; title: string; text: string }[]>;
  close(): Promise<void>;
};

export async function openPostgresLibrary(
  url: string,
  { embedder }: { embedder?: Embedder } = {},
): Promise<PostgresLibrary> {
  const db = drizzle(url);
  await migrateAlone(db);
  const near = embedder && meanings(db, embedder);
  const key = (row: { id: string; doc: string }) => `${row.doc} ${row.id}`;

  const filtered = ({ tag, under }: Search) =>
    and(
      tag ? sql`${tag} = any(${passages.tags})` : undefined,
      under ? within(passages.id, under) : undefined,
    );

  async function byMeaning(query: string, options: Search & { limit: number }) {
    if (!near) return [];
    // A tag is rare enough that the nearest few may all lack it.
    const found = await near.search(query, options.under, options.limit * (options.tag ? 50 : 1));
    if (!found.length) return [];
    const rows = await db
      .select()
      .from(passages)
      .where(
        and(
          sql`(${passages.id}, ${passages.doc}) in (${sql.join(
            found.map(({ id, doc }) => sql`(${id}, ${doc})`),
            sql`, `,
          )})`,
          filtered(options),
        ),
      );
    const byKey = new Map(rows.map((row) => [key(row), row]));
    return found.flatMap((item) => byKey.get(key(item)) ?? []).slice(0, options.limit);
  }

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
      const read = await near?.read(doc, found);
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
        await tx.delete(vectors).where(eq(vectors.doc, doc));
        for (const batch of batches(read ?? [])) await tx.insert(vectors).values(batch);
      });
    },

    async index() {
      if (!near) return 0;
      const unread = await near.unread();
      for (const doc of unread) {
        const rows = await db
          .select()
          .from(passages)
          .where(eq(passages.doc, doc))
          .orderBy(asc(passages.seq));
        for (const batch of batches(await near.read(doc, rows))) {
          await db.insert(vectors).values(batch);
        }
      }
      return unread.length;
    },

    async texts() {
      const held = new Map<string, { id: string; doc: string; title: string; text: string[] }>();
      // One document at a time, so no single query has to carry the whole library.
      for (const { doc } of await db.selectDistinct({ doc: passages.doc }).from(passages)) {
        const rows = await db
          .select({ id: passages.id, path: passages.path, text: passages.text })
          .from(passages)
          .where(eq(passages.doc, doc))
          .orderBy(asc(passages.seq));
        for (const { id, path, text } of rows) {
          const section = sectionOf(id);
          const key = `${doc} ${section}`;
          const own = path.findIndex((title) => title.startsWith("§"));
          const title = (own < 0 ? path : path.slice(0, own + 1)).join(" > ");
          const found = held.get(key) ?? { id: section, doc, title, text: [] };
          found.text.push(text);
          held.set(key, found);
        }
      }
      return [...held.values()].map((item) => ({ ...item, text: item.text.join("\n") }));
    },

    async sections() {
      const section = sql<string>`substring(${passages.id} from '^/us/(?:usc|cfr)/t[0-9]+/s[^/]+')`;
      const rows = await db
        .selectDistinctOn([section], { id: section, path: passages.path })
        .from(passages)
        .where(sql`${section} is not null`)
        .orderBy(section, asc(passages.seq));
      // The headings stop at the section's own; what is inside it is for reading.
      return rows.map(({ id, path }) => {
        const own = path.findIndex((title) => title.startsWith("§"));
        return { id, path: own < 0 ? path : path.slice(0, own + 1) };
      });
    },

    async search(query, options = {}) {
      const { limit = 10 } = options;
      const all = sql`plainto_tsquery('english', ${query})`;
      const some = sql`replace(plainto_tsquery('english', ${query})::text, '&', '|')::tsquery`;
      // How many of the words asked for a passage holds.
      const matched = sql`(select count(*) from unnest(tsvector_to_array(to_tsvector('english', ${query}))) as word
        where ${passages.words} @@ quote_literal(word)::tsquery)`;
      const match = (terms: SQL) =>
        db
          .select()
          .from(passages)
          .where(and(sql`${passages.words} @@ ${terms}`, filtered(options)))
          .orderBy(
            sql`${matched} desc`,
            sql`'proposed' = any(${passages.tags})`,
            sql`ts_rank_cd(${passages.words}, ${terms}, 1) desc`,
            asc(passages.id),
          )
          .limit(limit);
      // Passages with every word come first; the rest of the places go to those with some.
      const exact = await match(all);
      let words = exact;
      if (exact.length < limit) {
        const taken = new Set(exact.map(key));
        words = [...exact, ...(await match(some)).filter((row) => !taken.has(key(row)))];
      }
      const meant = await byMeaning(query, { ...options, limit });
      return complete(interleave([words, meant], key).slice(0, limit));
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
