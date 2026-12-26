import type { Scheduler } from "@lecit/ports";
import { fromPglite, PgBoss } from "pg-boss";
import type { Database } from "../database.ts";

export async function pgBossScheduler(
  database: Database,
  onError: (error: unknown) => void,
): Promise<Scheduler> {
  const boss = new PgBoss(
    typeof database === "string"
      ? { connectionString: database }
      : { db: fromPglite(database), backend: "pglite" },
  );
  boss.on("error", onError);
  await boss.start();
  return {
    async every(name, cron, run) {
      await boss.createQueue(name, { policy: "exclusive" });
      await boss.work(name, { pollingIntervalSeconds: 1 }, () => run());
      await boss.schedule(name, cron);
    },
    trigger: async (name) => void (await boss.send(name, {})),
    close: () => boss.stop(),
  };
}
