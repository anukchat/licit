import type { Block, Snapshot, Source } from "@lecit/domain";
import type { DocumentParser, Records, SourceConnector } from "@lecit/ports";

export type Reading = { records: Records; connector: SourceConnector; parser: DocumentParser };

const hashOf = async (blocks: Block[]) => {
  const bytes = new TextEncoder().encode(blocks.map((block) => block.text).join("\n"));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
};

/** Reads a source and saves a new snapshot only when its text changed. */
export async function refresh(
  { records, connector, parser }: Reading,
  { id: sourceId, ...source }: Source,
): Promise<{ snapshot: Snapshot; previous: Snapshot | undefined }> {
  const document = await connector.fetch({ id: sourceId, ...source });
  const blocks = await parser.parse(document);
  if (blocks.length === 0) throw new Error(`${source.url} has no readable text`);
  const hash = await hashOf(blocks);
  const previous = await records.latestSnapshot(sourceId);
  if (previous?.hash === hash) {
    await records.saveOriginal(previous.id, document);
    return { snapshot: previous, previous };
  }
  const snapshot: Snapshot = {
    ...source,
    id: `${sourceId}@${crypto.randomUUID().slice(0, 8)}`,
    sourceId,
    fetchedAt: new Date().toISOString(),
    hash,
    blocks,
  };
  await records.saveSnapshot(snapshot);
  await records.saveOriginal(snapshot.id, document);
  return { snapshot, previous };
}
