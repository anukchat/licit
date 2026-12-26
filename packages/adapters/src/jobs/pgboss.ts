import type { Scheduler } from "@lecit/ports";
import { PgBoss } from "pg-boss";

export async function pgBossScheduler(
  url: string,
  onError: (error: unknown) => void,
): Promise<Scheduler> {
  const boss = new PgBoss(url);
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
