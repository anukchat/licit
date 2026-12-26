import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import {
  dockerComputer,
  microsandboxComputer,
  openDatabase,
  openPostgresRecords,
  pgBossScheduler,
  webConnector,
} from "@lecit/adapters";
import { catalogue } from "@lecit/core";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { decider } from "./decider.ts";
import { modelsFor } from "./models.ts";
import { openLibrary } from "./open-library.ts";
import { wire } from "./wire.ts";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const model = config.LECIT_MODEL;
const models = modelsFor(model);

const database = await openDatabase(config.DATABASE_URL);
const records = await openPostgresRecords(database, config.LECIT_MIGRATIONS);
// The agent can answer without its computer, so failing to start it must not stop Lecit.
async function startComputer(image: string) {
  const name = "lecit-computer";
  const key = config.CLOAKBROWSER_LICENSE_KEY;
  const env: Record<string, string> = key ? { CLOAKBROWSER_LICENSE_KEY: key } : {};
  const msb = config.LECIT_MSB;
  const machine = msb
    ? microsandboxComputer({ msb, image, name, env })
    : dockerComputer({ image, name });
  try {
    await machine.start();
    return machine;
  } catch (error) {
    console.warn("Running without the agent's computer:", error);
  }
}

const image = config.LECIT_COMPUTER_IMAGE;
const computer = image ? await startComputer(image) : undefined;

const library = config.LECIT_LIBRARY ? await openLibrary(database) : undefined;

const { research, watch, host } = wire({
  library,
  decider: decider(),
  computer: computer?.env,
  records,
  connector: webConnector(),
  models,
  model,
  directory: resolve(root, config.LECIT_DATA, "sessions"),
});

const scheduler = await pgBossScheduler(database, (error) => console.error(error));
await scheduler.every("watch", config.LECIT_WATCH_CRON, watch);

const app = createApp({
  records,
  research,
  catalogue,
  checkNow: () => scheduler.trigger("watch"),
});
app.use("*", serveStatic({ root: resolve(root, config.LECIT_WEB) }));
serve({ fetch: app.fetch, hostname: config.HOST, port: config.PORT }, ({ port }) => {
  console.log(`Lecit is on http://${config.HOST}:${port}`);
});

void research.resume();

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, async () => {
    await scheduler.close();
    await host.close();
    await library?.close();
    await records.close();
    await computer?.stop();
    process.exit(0);
  });
}
