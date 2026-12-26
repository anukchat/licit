import type { Decider, Section } from "@lecit/ports";

type Node = { title: string; id?: string; children: Map<string, Node> };
type Scored = { node: Node; above: string[]; score: number };

const BATCH = 60;

function outline(sections: Section[]): Node {
  const root: Node = { title: "", children: new Map() };
  for (const { id, path } of sections) {
    let node = root;
    for (const title of path) {
      const next = node.children.get(title) ?? { title, children: new Map() };
      node.children.set(title, next);
      node = next;
    }
    node.id = id;
  }
  return root;
}

async function score(question: string, items: Scored[], decider: Decider): Promise<Scored[]> {
  const scored: Scored[] = [];
  for (let at = 0; at < items.length; at += BATCH) {
    const batch = items.slice(at, at + BATCH);
    const listed = batch.map(
      ({ node, above }, i) => `[h${i}] ${[...above.slice(-2), node.title].join(" > ")}`,
    );
    const questions = Object.fromEntries(
      batch.map((_, i) => [`h${i}`, `Could the law that answers the question be under [h${i}]?`]),
    );
    const scores = await decider.yes(
      `Question: ${question}\n\nParts of the law by their headings:\n${listed.join("\n")}`,
      questions,
    );
    scored.push(...batch.map((item, i) => ({ ...item, score: scores[`h${i}`] ?? 0 })));
  }
  return scored;
}

/**
 * Walks the law's own outline from the top, keeping the likeliest branches at each level, and
 * returns the sections it ends on, likeliest first.
 */
export async function funnel(
  question: string,
  sections: Section[],
  decider: Decider,
  { keep = 5 } = {},
): Promise<string[]> {
  const below = ({ node, above }: Scored): Scored[] =>
    [...node.children.values()].map((child) => ({
      node: child,
      above: node.title ? [...above, node.title] : above,
      score: 0,
    }));
  let kept = [{ node: outline(sections), above: [], score: 0 } as Scored];
  while (kept.some((item) => item.node.children.size)) {
    const done = kept.filter((item) => !item.node.children.size);
    const open = kept.filter((item) => item.node.children.size).flatMap(below);
    const scored = await score(question, open, decider);
    kept = [...done, ...scored].sort((a, b) => b.score - a.score).slice(0, keep);
  }
  return kept.flatMap((item) => (item.node.id ? [item.node.id] : []));
}
