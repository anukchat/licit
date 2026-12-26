import { readFile } from "node:fs/promises";
import { lostText, nestNumbered, type Part } from "@lecit/domain";
import { load } from "cheerio";
import { detect, readDocument } from "./read.ts";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** The file's visible text, found without the reader's own parser so the two can be compared. */
function sourceText(kind: string, raw: string): string {
  if (kind === "text") return raw;
  if (kind === "html") {
    const $ = load(raw);
    $("script, style, noscript, svg, nav, footer, aside, template").remove();
    const main = $("main").first();
    return (main.length ? main : $("body")).text();
  }
  return raw
    .replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>/g, "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (all, name: string) => {
      if (name[0] !== "#") return ENTITIES[name] ?? all;
      const hex = name[1] === "x";
      return String.fromCodePoint(Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10));
    });
}

function count(part: Part, kinds: Map<string, number>) {
  kinds.set(part.kind, (kinds.get(part.kind) ?? 0) + 1);
  for (const item of part.body) if (typeof item !== "string") count(item, kinds);
  return kinds;
}

for (const file of process.argv.slice(2)) {
  const started = performance.now();
  const bytes = await readFile(file);
  const kind = await detect(bytes);
  const read = await readDocument(bytes);
  // Only regulations show their levels through numbers alone.
  const { tree, problems } = kind === "ecfr" ? nestNumbered(read) : { tree: read, problems: [] };
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const lost = lostText(tree, sourceText(kind, bytes.toString("utf8")));
  console.log(file, kind, `${(bytes.length / 1e6).toFixed(1)} MB`, `${seconds}s`);
  console.log("  text:", lost ? `DIFFERS ${JSON.stringify(lost)}` : "all kept, in order");
  if (kind === "ecfr") console.log("  numbering:", problems.length, "numbers that do not follow");
  const top = [...count(tree, new Map())].sort((a, b) => b[1] - a[1]).slice(0, 8);
  console.log("  parts:", top.map(([name, n]) => `${name} ${n}`).join(", "));
}
