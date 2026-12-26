import { readFile } from "node:fs/promises";
import { detect, llmExtractor, readDocument } from "@lecit/adapters";
import { extractPiece } from "@lecit/core";
import { nestNumbered, pieces, within } from "@lecit/domain";
import { config } from "./config.ts";
import { modelsFor } from "./models.ts";

const [file, wanted, limit] = process.argv.slice(2);
if (!file || !wanted)
  throw new Error("Usage: pnpm extract <file> <section or paragraph id> [most passages]");

const bytes = await readFile(file);
const read = await readDocument(bytes);
const tree = (await detect(bytes)) === "ecfr" ? nestNumbered(read).tree : read;
const extractor = llmExtractor(modelsFor(config.LECIT_MODEL), config.LECIT_MODEL);
const chosen = pieces(tree)
  .filter((piece) => within(piece.id, wanted))
  .slice(0, limit ? Number(limit) : undefined);

let [facts, dropped, open, failed] = [0, 0, 0, 0];
for (const piece of chosen) {
  const started = Date.now();
  const spent = () => Math.round((Date.now() - started) / 1000);
  // One passage that fails must not lose the ones already read.
  try {
    const found = await extractPiece(extractor, piece);
    facts += found.facts.length;
    dropped += found.dropped.length;
    open += found.open.length;
    console.log(JSON.stringify({ id: piece.id, seconds: spent(), text: piece.text, ...found }));
  } catch (error) {
    failed += 1;
    const reason = error instanceof Error ? error.message : String(error);
    console.log(
      JSON.stringify({ id: piece.id, seconds: spent(), text: piece.text, error: reason }),
    );
  }
}
console.error(
  `${chosen.length} passages: ${facts} facts, ${dropped} dropped, ${open} unaccounted, ${failed} failed`,
);
