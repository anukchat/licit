import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  dockerComputer,
  geminiDecider,
  openPostgresLibrary,
  openPostgresRecords,
  pgBossScheduler,
  webConnector,
} from "@lecit/adapters";
import { catalogue } from "@lecit/core";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { modelsFor } from "./models.ts";
import { wire } from "./wire.ts";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const model = config.LECIT_MODEL;
const models = modelsFor(model);

const records = await openPostgresRecords(config.DATABASE_URL);
const image = config.LECIT_COMPUTER_IMAGE;
const computer = image ? dockerComputer({ image, name: "lecit-computer" }) : undefined;
await computer?.start();

const library = config.LECIT_LIBRARY ? await openPostgresLibrary(config.DATABASE_URL) : undefined;

const key = config.GEMINI_API_KEY;
const { research, watch, host } = wire({
  library,
  decider: key ? geminiDecider({ apiKey: key }) : undefined,
  computer: computer?.env,
  records,
  connector: webConnector(),
  models,
  model,
  directory: resolve(root, config.LECIT_DATA, "sessions"),
});

const scheduler = await pgBossScheduler(config.DATABASE_URL, (error) => console.error(error));
await scheduler.every("watch", config.LECIT_WATCH_CRON, watch);

const app = createApp({
  records,
  research,
  catalogue,
  checkNow: () => scheduler.trigger("watch"),
});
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
    await library?.close();
    await computer?.stop();
    process.exit(0);
  });
}
