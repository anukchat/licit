import type { Block } from "./source.ts";

export type BlockChange = { added: Block[]; removed: Block[] };

const key = (block: Block) => block.text.replace(/\s+/g, " ").trim();

export function diffBlocks(before: Block[], after: Block[]): BlockChange {
  const old = new Set(before.map(key));
  const current = new Set(after.map(key));
  return {
    added: after.filter((block) => !old.has(key(block))),
    removed: before.filter((block) => !current.has(key(block))),
  };
}
