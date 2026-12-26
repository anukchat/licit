import { diffBlocks, type Matter, type Snapshot, type Source } from "@lecit/domain";
import { updateMatter } from "./matters.ts";
import { type Reading, refresh } from "./snapshots.ts";

export type WatchOptions = Reading & {
  catalogue: Source[];
  recheck(matterId: string, prompt: string): Promise<unknown>;
  onError?: (error: unknown) => void;
};

type Cited = { matter: Matter; snapshot: Snapshot; quotes: string[] };

async function citations({ records }: WatchOptions): Promise<Cited[]> {
  const answered = (await records.matters()).filter((matter) => matter.status === "answered");
  const found = await Promise.all(
    answered.map(async (matter) => {
      const quotes = (await records.answer(matter.id))?.claims.flatMap((c) => c.quotes) ?? [];
      return Promise.all(
        [...new Set(quotes.map((quote) => quote.snapshotId))].map(async (id) => {
          const snapshot = await records.snapshot(id);
          const texts = quotes.filter((q) => q.snapshotId === id).map((q) => q.text);
          return snapshot && { matter, snapshot, quotes: texts };
        }),
      );
    }),
  );
  return found.flat().filter((item) => item !== undefined);
}

const prompt = (before: Snapshot, after: Snapshot) => {
  const { added, removed } = diffBlocks(before.blocks, after.blocks);
  const list = (blocks: typeof added) =>
    blocks
      .slice(0, 10)
      .map((block) => `- ${block.text.slice(0, 600)}`)
      .join("\n");
  return `The source ${after.sourceId} changed and a passage you cited is gone.
Removed:
${list(removed)}
Added:
${list(added)}
Search the source again and submit the whole answer, corrected where needed.`;
};

/** One heartbeat: quiet unless a cited passage is gone or a source cannot be read. */
export function createWatch(options: WatchOptions): () => Promise<void> {
  const { records, catalogue, recheck, onError } = options;
  return async () => {
    const cited = await citations(options);
    const stale = new Map<string, string[]>();
    for (const source of catalogue) {
      const users = cited.filter((item) => item.snapshot.sourceId === source.id);
      if (users.length === 0) continue;
      try {
        const { snapshot: latest } = await refresh(options, source);
        const present = new Set(latest.blocks.map((block) => block.text));
        for (const { matter, snapshot, quotes } of users) {
          if (quotes.every((quote) => present.has(quote))) continue;
          stale.set(matter.id, [...(stale.get(matter.id) ?? []), prompt(snapshot, latest)]);
        }
      } catch (error) {
        onError?.(error);
        const day = new Date().toISOString().slice(0, 10);
        for (const { matter } of users) {
          await updateMatter(records, matter.id, {
            note: `Could not check ${source.title} on ${day}.`,
          });
        }
      }
    }
    await Promise.all(
      [...stale].map(async ([id, prompts]) => {
        await recheck(id, prompts.join("\n\n"));
        const matter = await records.matter(id);
        if (matter?.status !== "answered" || matter.note) return;
        const day = new Date().toISOString().slice(0, 10);
        await updateMatter(records, id, { note: `Updated on ${day} after a source changed.` });
      }),
    );
  };
}
