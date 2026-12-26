import { readFile } from "node:fs/promises";
import { funnel, judged } from "@lecit/core";
import { within } from "@lecit/domain";
import { config } from "./config.ts";
import { decider } from "./decider.ts";
import { openLibrary } from "./open-library.ts";

type Case = [query: string, section: string];
const file = new URL("../../../evals/search.json", import.meta.url);
const sets: { tune: Case[]; heldOut: Case[]; fresh: Case[] } = JSON.parse(
  await readFile(file, "utf8"),
);
const words = await openLibrary();
const model = decider({ retries: 5 });
const library = model ? judged(words, model, { outline: config.LECIT_OUTLINE }) : words;
const search = config.LECIT_QMD
  ? "Search"
  : config.LECIT_MEANING
    ? "Word and meaning search"
    : "Word search";
const outline = model ? await words.sections() : [];
const added = [
  config.LECIT_QMD && `, by qmd${config.LECIT_QMD_RERANK ? " with its reranker" : ""}`,
  config.LECIT_EXPAND && `, with terms added by ${config.LECIT_MODEL.modelId}`,
  model && !config.LECIT_OUTLINE && ", without the outline",
]
  .filter(Boolean)
  .join("");
console.log(model ? `${search}${added}, ordered by ${model.name}` : `${search}${added} alone`);

for (const name of ["tune", "heldOut", "fresh"] as const) {
  let [found, reachable, outlined] = [0, 0, 0];
  for (const [query, section] of sets[name]) {
    const ids = (await library.search(query)).map((passage) => passage.id);
    const at = ids.findIndex((id) => within(id, section));
    if (at >= 0) found++;
    // What ordering could reach at best: the section among all the candidates.
    const candidates = await words.search(query, { limit: 60 });
    if (candidates.some((passage) => within(passage.id, section))) reachable++;
    // Whether walking the law's outline alone arrives at the section.
    const picked = model ? await funnel(query, outline, model) : [];
    if (picked.some((id) => within(id, section))) outlined++;
    console.log(at < 0 ? "MISS" : `#${at + 1}`.padEnd(4), name, query);
  }
  console.log(
    `${name}: ${found} of ${sets[name].length} in the first ten, ${reachable} among the sixty search candidates, ${outlined} reached by the outline`,
  );
}
await words.close();
