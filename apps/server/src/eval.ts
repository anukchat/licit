import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { builtinModels } from "@earendil-works/pi-ai/providers/all";
import { memoryRecords, webConnector } from "@lecit/adapters";
import { config } from "./config.ts";
import { type Case, score } from "./score.ts";
import { wire } from "./wire.ts";

const file = new URL("../../../evals/cases.json", import.meta.url);
const cases: Case[] = JSON.parse(readFileSync(file, "utf8"));
const directory = mkdtempSync(join(tmpdir(), "lecit-eval-"));
const { research, records, host } = wire({
  records: memoryRecords(),
  connector: webConnector(),
  models: builtinModels(),
  model: config.LECIT_MODEL,
  directory,
});

let passed = 0;
for (const item of cases) {
  const { matter, settled } = await research.ask(item.question);
  await settled;
  const problems = score(item, await records.answer(matter.id));
  if (problems.length === 0) passed++;
  console.log(problems.length ? "FAIL" : "PASS", item.question, problems.join(" "));
}
console.log(`${passed} of ${cases.length} passed`);
await host.close();
rmSync(directory, { recursive: true, force: true });
process.exitCode = passed === cases.length ? 0 : 1;
