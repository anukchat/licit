import { describe, expect, it } from "vitest";
import { openDatabase } from "../database.ts";
import { pgBossScheduler } from "./pgboss.ts";

const urls = ["pglite:memory://", process.env.DATABASE_URL].filter((url) => url !== undefined);

describe.each(urls)("pgBossScheduler on %s", (url) => {
  it("runs a triggered job", async () => {
    const database = await openDatabase(url);
    const scheduler = await pgBossScheduler(database, (error) => expect.fail(String(error)));
    const ran = Promise.withResolvers<void>();
    await scheduler.every("test-job", "0 0 1 1 *", async () => ran.resolve());
    await scheduler.trigger("test-job");
    await ran.promise;
    await scheduler.close();
    if (typeof database !== "string") await database.close();
  }, 20_000);
});
