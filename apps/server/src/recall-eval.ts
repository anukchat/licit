import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { judged } from "@lecit/core";
import { z } from "zod";
import { config } from "./config.ts";
import { decider } from "./decider.ts";
import { openLibrary } from "./open-library.ts";
import { recall } from "./recall.ts";

const file = process.argv[2];
if (!file) throw new Error("Usage: pnpm eval:recall <questions.json>");
const { questions } = z
  .object({
    questions: z.array(
      z.object({
        set: z.string(),
        question: z.string(),
        sections: z.array(z.object({ id: z.string() })),
      }),
    ),
  })
  .parse(JSON.parse(await readFile(resolve(process.env.INIT_CWD ?? ".", file), "utf8")));

const words = await openLibrary();
const model = decider({ retries: 5 });
const library = model
  ? judged(words, model, { outline: config.LECIT_OUTLINE, links: config.LECIT_LINKS })
  : words;

// A section that was never loaded cannot be found, so it is left out and said.
const held = new Map<string, boolean>();
async function holds(id: string) {
  if (!held.has(id)) {
    const { passage, under } = await words.get(id);
    held.set(id, Boolean(passage) || under.length > 0);
  }
  return held.get(id);
}

const sets = new Map<string, { ten: number; sixty: number; all: number }[]>();
let [left, skipped] = [0, 0];
const started = Date.now();
for (const { set, question, sections } of questions) {
  const needed: string[] = [];
  for (const { id } of sections) {
    if (await holds(id)) needed.push(id);
    else left++;
  }
  if (!needed.length) {
    skipped++;
    continue;
  }
  const found = (await library.search(question, { limit: 60 })).map((passage) => passage.id);
  const ten = recall(found, needed, 10);
  const scores = sets.get(set) ?? [];
  scores.push({ ten, sixty: recall(found, needed, 60), all: ten === 1 ? 1 : 0 });
  sets.set(set, scores);
}
const mean = (values: number[]) =>
  (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(3);
for (const [set, scores] of sets) {
  console.log(
    `${set}: ${scores.length} questions, recall in first 10 ${mean(scores.map((s) => s.ten))}, in first 60 ${mean(scores.map((s) => s.sixty))}, all sections in first 10 for ${scores.filter((s) => s.all).length}`,
  );
}
console.log(
  `${left} needed sections not loaded, ${skipped} questions skipped, ${Math.round((Date.now() - started) / 1000)} s`,
);
await words.close();
