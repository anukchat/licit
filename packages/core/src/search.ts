import type { Block } from "@lecit/domain";

const words = (text: string) => new Set(text.toLowerCase().match(/[$\d][\d,.-]*\d|[a-z0-9]+/g));

export function searchBlocks(blocks: Block[], query: string, limit: number): Block[] {
  const indexed = blocks.map((block) => ({ block, words: words(block.text) }));
  const weights = [...words(query)].map((word) => {
    const hits = indexed.filter((item) => item.words.has(word)).length;
    return { word, weight: hits ? Math.log(1 + blocks.length / hits) : 0 };
  });
  return indexed
    .map((item) => ({
      block: item.block,
      score: weights.reduce((sum, w) => sum + (item.words.has(w.word) ? w.weight : 0), 0),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.block);
}
