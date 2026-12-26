import type { Block, Snapshot } from "@lecit/domain";

export type Official = { kind: "page" | "pdf"; url: string };

/** Where the publisher shows a library provision as its own document. */
export function officialDocument({
  sourceId,
  url,
}: Pick<Snapshot, "sourceId" | "url">): Official | undefined {
  const address = /^library:(\/us\/.+)$/.exec(sourceId)?.[1];
  if (!address) return;
  const law = /^\/us\/pl\/(\d+)\/(\d+)/.exec(address);
  if (law) {
    const name = `PLAW-${law[1]}publ${law[2]}`;
    return { kind: "pdf", url: `https://www.govinfo.gov/content/pkg/${name}/pdf/${name}.pdf` };
  }
  const rule = /^\/us\/cfr\/t(\d+)\/s(([^./]+)\.[^/]+)/.exec(address);
  if (rule) {
    const [, title, section, part] = rule;
    const base = "https://www.ecfr.gov/api/renderer/v1/content/enhanced/current";
    return { kind: "page", url: `${base}/title-${title}?part=${part}&section=${section}` };
  }
  return { kind: "page", url };
}

const bare = (text: string) =>
  text
    .replace(/^\/us\/\S+:\s*/, "")
    .toLowerCase()
    .replace(/[^a-z0-9$]+/g, "");

/** The blocks of the publisher's document that hold a quoted passage. */
export function matchBlocks(blocks: Block[], quote: string): string[] {
  const wanted = bare(quote);
  return blocks
    .filter((block) => {
      const text = bare(block.text);
      if (text.length < 25) return false;
      return wanted.includes(text) || text.includes(wanted.slice(0, 80));
    })
    .map((block) => block.id);
}
