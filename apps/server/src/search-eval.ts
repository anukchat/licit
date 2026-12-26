import { readFile } from "node:fs/promises";
import { openPostgresLibrary } from "@lecit/adapters";
import { judged } from "@lecit/core";
import { within } from "@lecit/domain";
import { config } from "./config.ts";
import { decider } from "./decider.ts";

type Case = [query: string, section: string];
const file = new URL("../../../evals/search.json", import.meta.url);
const sets: { tune: Case[]; heldOut: Case[] } = JSON.parse(await readFile(file, "utf8"));
const words = await openPostgresLibrary(config.DATABASE_URL);
const model = decider({ retries: 5 });
const library = model ? judged(words, model) : words;
console.log(model ? `Word search, ordered by ${model.name}` : "Word search alone");

for (const name of ["tune", "heldOut"] as const) {
  let [found, reachable] = [0, 0];
  for (const [query, section] of sets[name]) {
    const ids = (await library.search(query)).map((passage) => passage.id);
    const at = ids.findIndex((id) => within(id, section));
    if (at >= 0) found++;
    // What ordering could reach at best: the section among all the candidates.
    const candidates = await words.search(query, { limit: 60 });
    if (candidates.some((passage) => within(passage.id, section))) reachable++;
    console.log(at < 0 ? "MISS" : `#${at + 1}`.padEnd(4), name, query);
  }
  console.log(
    `${name}: ${found} of ${sets[name].length} in the first ten, ${reachable} among the sixty candidates`,
  );
}
await words.close();
