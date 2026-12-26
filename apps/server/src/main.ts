import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { builtinModels } from "@earendil-works/pi-ai/providers/all";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  dockerComputer,
  openPostgresRecords,
  pgBossScheduler,
  webConnector,
} from "@lecit/adapters";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { wire } from "./wire.ts";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const models = builtinModels();
const model = config.LECIT_MODEL;
if (!models.getModel(model.provider, model.modelId)) {
  throw new Error(`Unknown model ${model.provider}/${model.modelId}`);
}

const records = await openPostgresRecords(config.DATABASE_URL);
const image = config.LECIT_COMPUTER_IMAGE;
const computer = image ? dockerComputer({ image, name: "lecit-computer" }) : undefined;
await computer?.start();

const { research, watch, steps, host } = wire({
  computer: computer?.env,
  records,
  connector: webConnector(),
  models,
  model,
  directory: resolve(root, config.LECIT_DATA, "sessions"),
});

const scheduler = await pgBossScheduler(config.DATABASE_URL, (error) => console.error(error));
await scheduler.every("watch", config.LECIT_WATCH_CRON, watch);

const app = createApp({ records, research, steps, checkNow: () => scheduler.trigger("watch") });
app.use("*", serveStatic({ root: resolve(root, "apps/web/dist") }));
serve({ fetch: app.fetch, hostname: config.HOST, port: config.PORT }, ({ port }) => {
  console.log(`Lecit is on http://${config.HOST}:${port}`);
});

void research.resume();

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, async () => {
    await scheduler.close();
    await host.close();
    await records.close();
    await computer?.stop();
    process.exit(0);
  });
}
