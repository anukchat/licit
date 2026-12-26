import type { Amendment, Citation, Layer, Passage, Source } from "@lecit/domain";
import {
  type DocumentParser,
  defineTool,
  type Library,
  type Records,
  type Tool,
} from "@lecit/ports";
import { z } from "zod";
import { changedSince, libraryAgent } from "./library.ts";
import { refresh } from "./snapshots.ts";

// Where a person can read each kind of address. What has no publisher page cannot be cited.
const PUBLISHERS: [address: RegExp, layer: Layer, url: (...parts: string[]) => string][] = [
  [
    /^\/us\/usc\/t(\d+)\/s([^/]+)/,
    "statute",
    (title, section) =>
      `https://uscode.house.gov/view.xhtml?req=granuleid:USC-prelim-title${title}-section${section}`,
  ],
  [
    /^\/us\/cfr\/t(\d+)\/s([^/]+)/,
    "regulation",
    (title, section) => `https://www.ecfr.gov/current/title-${title}/section-${section}`,
  ],
  [
    /^\/us\/pl\/(\d+)\/(\d+)/,
    "statute",
    (congress, law) => `https://www.govinfo.gov/app/details/PLAW-${congress}publ${law}`,
  ],
];

function sourceOf(address: string, title: string): Source | undefined {
  for (const [pattern, layer, url] of PUBLISHERS) {
    const match = pattern.exec(address);
    if (match) return { id: `library:${address}`, title, url: url(...match.slice(1)), layer };
  }
}

const escapeText = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type Provisions = { library: Library; records: Records; parser: DocumentParser };

/** Library search and reading, where what is read is saved so that it can be cited and checked. */
export function provisionTools({ library, records, parser }: Provisions): Tool[] {
  const [search, browse] = libraryAgent(library).tools;
  if (!search || !browse) return [];

  const read = defineTool({
    name: "read_provision",
    description:
      "Read a provision of the library at an address. Returns the snapshot id and numbered blocks to cite.",
    parameters: z.object({ address: z.string().min(1) }),
    repeatable: true,
    async execute({ address }, context) {
      const at = address.replace(/\/$/, "");
      const { passage, under } = await library.get(at);
      const all = [...(passage ? [passage] : []), ...under];
      const { output, view } = await browse.execute({ address: at }, context);
      const [first] = all;
      if (!first) return { output };
      const source = sourceOf(at, first.path.slice(-2).join(" > ") || at);
      if (!source || all.some((item) => item.tags.includes("proposed"))) {
        return {
          output: `${output}\nThis is not enacted or has no publisher page: it cannot be cited.`,
          ...(view && { view }),
        };
      }
      const paragraphs = [first.path.join(" > "), ...all.slice(0, 80).flatMap(paragraphsOf)];
      const page = `<html><head></head><body><main>${paragraphs
        .map((text) => `<p>${escapeText(text)}</p>`)
        .join("")}</main></body></html>`;
      const connector = {
        fetch: async () => ({ bytes: new TextEncoder().encode(page), contentType: "text/html" }),
      };
      const { snapshot } = await refresh({ records, parser, connector }, source);
      const blocks = snapshot.blocks.map((block) => `${block.id}: ${block.text.slice(0, 1200)}`);
      // What cites it follows the blocks, so an amendment is never missed.
      const citing = output.slice(Math.max(0, output.indexOf("\nCited by ")));
      const changed = at.startsWith("/us/usc/")
        ? []
        : await changedSince(library, [...new Set(all.flatMap((item) => item.cites))]);
      const warning = changed.length
        ? `Changed since, in what this cites (read those to cite them):\n${changed.join("\n")}\n`
        : "";
      const head = `snapshot ${snapshot.id}\nCite these blocks with snapshotId "${snapshot.id}".`;
      return {
        ...(view && { view }),
        output: `${warning}${head}\n${blocks.join("\n").slice(0, 10_000)}${output.includes("\nCited by ") ? citing : ""}`,
      };
    },
  });

  return [{ ...search, name: "search_library" }, read];
}

function paragraphsOf({ id, text, applies }: Passage) {
  // One block, so citing an amendment cites the date it applies from as well.
  return [applies ? `${id}: ${text} It ${applies}` : `${id}: ${text}`];
}

const asAddress = (id: string) => (/^\/?us\//.test(id) ? `/${id.replace(/^\//, "")}` : undefined);

/** A model often cites the address it read instead of the snapshot and block ids. */
export async function byAddress(records: Records, citation: Citation): Promise<Citation> {
  const base = asAddress(citation.snapshotId);
  if (!base) return citation;
  for (const id of citation.blockIds) {
    const address = asAddress(id) ?? (/^B\d+$/.test(id) ? base : `${base}/${id}`);
    // What was read may have been the address itself or something above it.
    for (let read = address; read.lastIndexOf("/") > 0; read = read.replace(/\/[^/]*$/, "")) {
      const snapshot = await records.latestSnapshot(`library:${read}`);
      if (!snapshot) continue;
      const blocks = snapshot.blocks.filter(
        (block) =>
          block.id === id || [":", "/"].some((end) => block.text.startsWith(`${address}${end}`)),
      );
      if (blocks.length) {
        return { snapshotId: snapshot.id, blockIds: blocks.map((block) => block.id) };
      }
    }
  }
  return citation;
}

/** Enacted passages that change this amount. */
export function libraryAmendments(library: Library) {
  return async (amount: string): Promise<Amendment[]> => {
    const found = await library.search(amount, { tag: "amends", limit: 50 });
    const exact = new RegExp(`\\${amount}(?![\\d,])`);
    return found
      .filter((item) => !item.tags.includes("proposed") && exact.test(item.text))
      .map(({ text, applies }) => ({ text, ...(applies && { applies }) }));
  };
}
