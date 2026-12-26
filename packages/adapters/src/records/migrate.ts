import { fileURLToPath } from "node:url";
import type { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Pool } from "pg";

export const MIGRATIONS = fileURLToPath(new URL("../../migrations", import.meta.url));
// Any number will do, as long as everything that migrates uses the same one.
const LOCK = 5_264_001;

/** Two programs starting on a new database must not create its tables at once. */
export async function migrateAlone(
  db: ReturnType<typeof drizzle> & { $client: Pool },
  migrationsFolder = MIGRATIONS,
) {
  const client = await db.$client.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [LOCK]);
    await migrate(db, { migrationsFolder });
  } finally {
    await client.query("select pg_advisory_unlock($1)", [LOCK]);
    client.release();
  }
}
