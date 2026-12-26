import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as embedded } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from "../database.ts";
import { MIGRATIONS, migrateAlone } from "./migrate.ts";

export type Db = PgDatabase<PgQueryResultHKT>;

/** Migrated and ready; closing an embedded database closes it for everyone sharing it. */
export async function openDrizzle(database: Database, migrationsFolder = MIGRATIONS) {
  if (typeof database === "string") {
    const db = drizzle(database);
    await migrateAlone(db, migrationsFolder);
    return { db: db as Db, close: () => db.$client.end() };
  }
  const db = embedded(database);
  await migrate(db, { migrationsFolder });
  const close = async () => {
    if (!database.closed) await database.close();
  };
  return { db: db as Db, close };
}
