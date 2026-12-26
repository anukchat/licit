import { readFile } from "node:fs/promises";
import { detect, llmExtractor, readDocument } from "@lecit/adapters";
import { extractPiece } from "@lecit/core";
import { nestNumbered, pieces } from "@lecit/domain";
import { config } from "./config.ts";
import { modelsFor } from "./models.ts";

const [file, wanted] = process.argv.slice(2);
if (!file || !wanted) throw new Error("Usage: pnpm extract <file> <section or paragraph id>");

const bytes = await readFile(file);
const read = await readDocument(bytes);
const tree = (await detect(bytes)) === "ecfr" ? nestNumbered(read).tree : read;
const extractor = llmExtractor(modelsFor(config.LECIT_MODEL), config.LECIT_MODEL);
const chosen = pieces(tree).filter((piece) => piece.id.startsWith(wanted));

let [facts, dropped, open] = [0, 0, 0];
for (const piece of chosen) {
  const found = await extractPiece(extractor, piece);
  facts += found.facts.length;
  dropped += found.dropped.length;
  open += found.open.length;
  console.log(JSON.stringify({ id: piece.id, text: piece.text, ...found }, undefined, 2));
}
console.error(`${chosen.length} passages: ${facts} facts, ${dropped} dropped, ${open} unaccounted`);
