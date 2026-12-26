import { fileURLToPath } from "node:url";
import { Answer, Entry, Matter, SessionRecord, Snapshot } from "@lecit/domain";
import type { Records } from "@lecit/ports";
import { asc, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as embedded } from "drizzle-orm/pglite";
import { migrate as migrateEmbedded } from "drizzle-orm/pglite/migrator";
import type { Database } from "../database.ts";
import { answers, entries, matters, originals, sessions, snapshots } from "./schema.ts";

const MIGRATIONS = fileURLToPath(new URL("../../migrations", import.meta.url));

type Db = PgDatabase<PgQueryResultHKT>;

async function connect(database: Database, migrationsFolder: string) {
  if (typeof database === "string") {
    const db = drizzle(database);
    await migrate(db, { migrationsFolder });
    return { db: db as Db, close: () => db.$client.end() };
  }
  const db = embedded(database);
  await migrateEmbedded(db, { migrationsFolder });
  return { db: db as Db, close: () => database.close() };
}

export async function openPostgresRecords(
  database: Database,
  migrationsFolder = MIGRATIONS,
): Promise<Records & { close(): Promise<void> }> {
  const { db, close } = await connect(database, migrationsFolder);
  const first = <T>(rows: { data: unknown }[], schema: { parse(data: unknown): T }) =>
    rows[0] && schema.parse(rows[0].data);

  return {
    async saveSnapshot(data) {
      const { id, sourceId, fetchedAt } = data;
      await db.insert(snapshots).values({ id, sourceId, fetchedAt, data }).onConflictDoNothing();
    },
    snapshot: async (id) =>
      first(await db.select().from(snapshots).where(eq(snapshots.id, id)), Snapshot),
    latestSnapshot: async (sourceId) =>
      first(
        await db
          .select()
          .from(snapshots)
          .where(eq(snapshots.sourceId, sourceId))
          .orderBy(desc(snapshots.fetchedAt))
          .limit(1),
        Snapshot,
      ),
    async saveOriginal(snapshotId, document) {
      await db
        .insert(originals)
        .values({ snapshotId, ...document })
        .onConflictDoNothing();
    },
    async original(snapshotId) {
      const [row] = await db.select().from(originals).where(eq(originals.snapshotId, snapshotId));
      return row && { bytes: row.bytes, contentType: row.contentType };
    },
    async saveMatter(data) {
      await db
        .insert(matters)
        .values({ id: data.id, createdAt: data.createdAt, data })
        .onConflictDoUpdate({ target: matters.id, set: { data } });
    },
    matter: async (id) => first(await db.select().from(matters).where(eq(matters.id, id)), Matter),
    matters: async () =>
      (await db.select().from(matters).orderBy(desc(matters.createdAt))).map((row) =>
        Matter.parse(row.data),
      ),
    async saveAnswer(data) {
      await db
        .insert(answers)
        .values({ matterId: data.matterId, data })
        .onConflictDoUpdate({ target: answers.matterId, set: { data } });
    },
    answer: async (matterId) =>
      first(await db.select().from(answers).where(eq(answers.matterId, matterId)), Answer),
    async addEntry(matterId, data) {
      await db.insert(entries).values({ matterId, data });
    },
    entries: async (matterId) =>
      (
        await db
          .select()
          .from(entries)
          .where(eq(entries.matterId, matterId))
          .orderBy(asc(entries.seq))
      ).map((row) => Entry.parse(row.data)),
    async saveSession(data) {
      await db
        .insert(sessions)
        .values({ id: data.id, done: data.done, data })
        .onConflictDoUpdate({ target: sessions.id, set: { done: data.done, data } });
    },
    session: async (id) =>
      first(await db.select().from(sessions).where(eq(sessions.id, id)), SessionRecord),
    openSessions: async () =>
      (await db.select().from(sessions).where(eq(sessions.done, false))).map((row) =>
        SessionRecord.parse(row.data),
      ),
    close,
  };
}
