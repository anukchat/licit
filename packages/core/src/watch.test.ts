import type { Matter, Snapshot } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import { mapRecords } from "./testing.ts";
import { createWatch } from "./watch.ts";

const source = { id: "law", title: "Law", url: "https://example.test", layer: "statute" as const };
const at = "2026-01-01T00:00:00.000Z";

async function setup(page: () => string[]) {
  const records = mapRecords();
  const cited: Snapshot = {
    ...source,
    id: "law@1",
    sourceId: "law",
    fetchedAt: at,
    hash: "old",
    blocks: [{ id: "B1", text: "The threshold is $2,000." }],
  };
  const matter: Matter = { id: "m1", question: "Q?", status: "answered", createdAt: at };
  await records.saveSnapshot(cited);
  await records.saveMatter(matter);
  await records.saveAnswer({
    matterId: "m1",
    createdAt: at,
    claims: [
      {
        text: "The threshold is $2,000.",
        citations: [{ snapshotId: "law@1", blockIds: ["B1"] }],
        quotes: [{ snapshotId: "law@1", blockId: "B1", text: "The threshold is $2,000." }],
        status: "supported",
        problems: [],
      },
    ],
  });
  const rechecked: string[] = [];
  const errors: unknown[] = [];
  const check = createWatch({
    records,
    catalogue: [source],
    connector: { fetch: async () => ({ bytes: new Uint8Array(), contentType: "text/html" }) },
    parser: {
      parse: async () => page().map((text, i) => ({ id: `B${i + 1}`, text })),
      annotate: async () => "",
    },
    recheck: async (_, prompt) => void rechecked.push(prompt),
    onError: (error) => errors.push(error),
  });
  return { records, check, rechecked, errors };
}

describe("watch", () => {
  it("stays quiet while the cited passages are still there", async () => {
    const { check, rechecked } = await setup(() => ["New preface.", "The threshold is $2,000."]);
    await check();
    expect(rechecked).toEqual([]);
  });

  it("asks for a recheck when a cited passage is gone", async () => {
    const { check, rechecked } = await setup(() => ["The threshold is $2,100."]);
    await check();
    expect(rechecked).toHaveLength(1);
    expect(rechecked[0]).toContain("$2,100");
  });

  it("says so when a source cannot be read", async () => {
    const { records, check, errors } = await setup(() => []);
    await check();
    expect(errors).toHaveLength(1);
    expect((await records.matter("m1"))?.note).toMatch(/^Could not check Law/);
  });
});
