import type { Part } from "@lecit/domain";
import { LiteParse } from "@llamaindex/liteparse";
import { type AnyNode, type Element, isTag } from "domhandler";
import { fileTypeFromBuffer } from "file-type";
import { parseDocument } from "htmlparser2";
import { jsonTree } from "./json.ts";
import { markdownTree } from "./markdown.ts";
import { anyXml, congressBill, ecfr, html, uslm } from "./schemas.ts";
import { type Schema, tidy, walk } from "./walk.ts";

const XML_SCHEMAS: Record<string, Schema> = {
  uslm,
  ecfr,
  "congress-bill": congressBill,
  xml: anyXml,
};

// A heading line or a table rule marks Markdown; JSON has to parse, whole.
function plainKind(text: string): string {
  if (/^\s*[[{]/.test(text)) {
    try {
      JSON.parse(text);
      return "json";
    } catch {}
  }
  return /^#{1,6} \S|^\|?[\s:-]*-{3}[\s:|-]*\|/m.test(text) ? "markdown" : "text";
}

// Character recognition downloads its language data, so only a page with no text of its own uses it.
async function pdfText(bytes: Uint8Array): Promise<string> {
  const parse = async (ocrEnabled: boolean) => {
    const parser = new LiteParse({ outputFormat: "markdown", quiet: true, ocrEnabled });
    return (await parser.parse(Buffer.from(bytes))).text;
  };
  const text = await parse(false);
  return text.trim() ? text : parse(true);
}

/** What the content is, whatever the file is called. */
export async function detect(bytes: Uint8Array): Promise<string> {
  const binary = await fileTypeFromBuffer(bytes);
  if (binary && binary.ext !== "xml") return binary.ext;
  const head = new TextDecoder().decode(bytes.subarray(0, 4096));
  const root = head
    .replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE\s+(?!html)[^>[]*(\[[\s\S]*?\])?>/gi, "")
    .match(/^\s*<(!doctype\s+html|[A-Za-z][\w:.-]*)/i)?.[1];
  if (!root) return plainKind(new TextDecoder().decode(bytes));
  // Laws and bills use the same markup under other root names.
  if (root === "uscDoc" || /xmlns="[^"]*\/uslm[/"]/.test(head)) return "uslm";
  if (/^(ECFR|DLPSTEXTCLASS|DIV\d)$/.test(root)) return "ecfr";
  if (/^(!doctype\s+html|html)$/i.test(root)) return "html";
  if (/^(bill|resolution|amendment-doc)$/.test(root)) return "congress-bill";
  return "xml";
}

function find(nodes: AnyNode[], name: string): Element | undefined {
  for (const node of nodes) {
    if (!isTag(node)) continue;
    const found = node.name === name ? node : find(node.children, name);
    if (found) return found;
  }
}

/** Puts everything after a heading under it, until a heading of the same or a higher level. */
function nestByHeading(root: Part): Part {
  const open: { level: number; part: Part }[] = [{ level: 0, part: root }];
  const items = root.body.splice(0);
  for (const item of items) {
    const level = typeof item === "string" ? 0 : Number(/^h([1-6])$/.exec(item.kind)?.[1] ?? 0);
    if (level && typeof item !== "string") {
      while ((open.at(-1)?.level ?? 0) >= level) open.pop();
      const section: Part = { kind: "section", heading: tidy(textOfAll(item)), body: [] };
      open.at(-1)?.part.body.push(section);
      open.push({ level, part: section });
    } else open.at(-1)?.part.body.push(item);
  }
  return root;
}

const textOfAll = (part: Part): string =>
  part.body.map((item) => (typeof item === "string" ? item : textOfAll(item))).join(" ");

export async function readDocument(bytes: Uint8Array): Promise<Part> {
  const kind = await detect(bytes);
  const root: Part = { kind: "document", body: [] };
  if (kind === "text") {
    const paragraphs = new TextDecoder().decode(bytes).split(/\n\s*\n/);
    root.body = paragraphs.map(tidy).filter(Boolean);
    return root;
  }
  if (kind === "pdf") return markdownTree(await pdfText(bytes));
  if (kind === "markdown") return markdownTree(new TextDecoder().decode(bytes));
  if (kind === "json") return jsonTree(JSON.parse(new TextDecoder().decode(bytes)));
  const schema = XML_SCHEMAS[kind];
  if (!schema && kind !== "html") throw new Error(`No reader for ${kind} yet`);
  const { children } = parseDocument(new TextDecoder().decode(bytes), { xmlMode: !!schema });
  if (schema) return walk(children, schema, root);
  const main = find(children, "main") ?? find(children, "body");
  return nestByHeading(walk(main ? [main] : children, html, root));
}
