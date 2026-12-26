import { describe, expect, it } from "vitest";
import { pgBossScheduler } from "./pgboss.ts";

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("pgBossScheduler", () => {
  it("runs a triggered job", async () => {
    const scheduler = await pgBossScheduler(url ?? "", (error) => expect.fail(String(error)));
    const ran = Promise.withResolvers<void>();
    await scheduler.every("test-job", "0 0 1 1 *", async () => ran.resolve());
    await scheduler.trigger("test-job");
    await ran.promise;
    await scheduler.close();
  }, 20_000);
});
