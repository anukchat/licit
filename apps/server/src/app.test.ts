import { memoryRecords } from "@lecit/adapters";
import type { Research } from "@lecit/core";
import type { Source } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";

const law: Source = { id: "law", title: "Law", url: "https://example.test", layer: "statute" };
const createdAt = "2026-01-01T00:00:00.000Z";

async function app() {
  const records = memoryRecords();
  await records.saveMatter({ id: "m1", question: "Threshold?", status: "answered", createdAt });
  await records.saveSnapshot({
    ...law,
    id: "law@1",
    sourceId: "law",
    fetchedAt: createdAt,
    hash: "1",
    blocks: [{ id: "B1", text: "A rule." }],
  });
  await records.saveAnswer({
    matterId: "m1",
    createdAt,
    claims: [
      {
        text: "A rule.",
        status: "supported",
        problems: [],
        citations: [{ snapshotId: "law@1", blockIds: ["B1"] }],
        quotes: [{ snapshotId: "law@1", blockId: "B1", text: "A rule." }],
      },
    ],
  });
  const research = {} as Research;
  return createApp({ records, research, catalogue: [law], checkNow: async () => {} });
}

describe("api", () => {
  it("shows a matter with the sources its answer cites", async () => {
    const api = await app();
    const shown = await api.request("/api/matters/m1");
    expect(await shown.json()).toMatchObject({
      matter: { question: "Threshold?" },
      snapshots: [{ id: "law@1" }],
    });
    expect((await api.request("/api/matters/nope")).status).toBe(404);
  });

  it("lists each watched source with the matters that rely on it", async () => {
    const api = await app();
    expect(await (await api.request("/api/sources")).json()).toEqual([
      { ...law, savedAt: createdAt, matterIds: ["m1"] },
    ]);
  });

  it("rejects another site's form", async () => {
    const api = await app();
    const form = { method: "POST", body: "{}" };
    expect((await api.request("/api/watch", form)).status).toBe(415);
  });

  it("serves a saved page with the passage marked and scripts shut off", async () => {
    const api = await app();
    const page = await api.request("/api/snapshots/law@1/page?mark=B1");
    const policy = page.headers.get("content-security-policy");
    expect(policy).toContain("sandbox allow-scripts;");
    expect(policy).toMatch(/script-src 'sha256-[^']+';/);
    expect(await page.text()).toContain('id="lecit-B1" class="lecit-cited">A rule.');
    expect((await api.request("/api/snapshots/nope/page")).status).toBe(404);
  });
});
