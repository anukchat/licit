import type { Matter, Snapshot } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import type { Records } from "../records.ts";

const id = () => crypto.randomUUID();

const snapshot = (sourceId: string, fetchedAt: string): Snapshot => ({
  id: id(),
  sourceId,
  title: "Law",
  url: "https://example.test/law",
  layer: "statute",
  fetchedAt,
  hash: id(),
  blocks: [{ id: "B1", text: "A rule.", page: 2 }],
});

const matter = (createdAt: string): Matter => ({
  id: id(),
  question: "Do I file?",
  status: "researching",
  createdAt,
});

export function describeRecords(name: string, open: () => Promise<Records>) {
  describe(`Records: ${name}`, () => {
    it("returns the newest snapshot of a source and keeps the old one", async () => {
      const records = await open();
      const source = id();
      const older = snapshot(source, "2026-01-01T00:00:00.000Z");
      const newer = snapshot(source, "2026-02-01T00:00:00.000Z");
      await records.saveSnapshot(newer);
      await records.saveSnapshot(older);
      expect(await records.latestSnapshot(source)).toEqual(newer);
      expect(await records.snapshot(older.id)).toEqual(older);
      expect(await records.latestSnapshot(id())).toBeUndefined();
    });

    it("updates a matter in place and lists the newest first", async () => {
      const records = await open();
      const first = matter("2099-01-01T00:00:00.000Z");
      const second = matter("2099-02-01T00:00:00.000Z");
      await records.saveMatter(first);
      await records.saveMatter(second);
      await records.saveMatter({ ...first, status: "answered", note: "done" });
      expect(await records.matter(first.id)).toMatchObject({ status: "answered", note: "done" });
      const ids = (await records.matters()).map((item) => item.id);
      expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
    });

    it("keeps one answer per matter", async () => {
      const records = await open();
      const matterId = id();
      const answer = { matterId, claims: [], createdAt: "2026-01-01T00:00:00.000Z" };
      await records.saveAnswer(answer);
      await records.saveAnswer({ ...answer, createdAt: "2026-02-01T00:00:00.000Z" });
      expect(await records.answer(matterId)).toMatchObject({
        createdAt: "2026-02-01T00:00:00.000Z",
      });
    });

    it("keeps a matter's entries in the order they were added", async () => {
      const records = await open();
      const matterId = id();
      const asked = { type: "user" as const, id: id(), text: "Do I file?" };
      const looked = { type: "tool" as const, id: id(), name: "search_source", args: { q: "x" } };
      await records.addEntry(matterId, asked);
      await records.addEntry(id(), { ...asked, id: id() });
      await records.addEntry(matterId, looked);
      expect(await records.entries(matterId)).toEqual([asked, looked]);
    });

    it("keeps the first downloaded copy of a snapshot byte for byte", async () => {
      const records = await open();
      const snapshotId = id();
      const page = { bytes: new Uint8Array([60, 0, 200, 62]), contentType: "text/html" };
      await records.saveOriginal(snapshotId, page);
      await records.saveOriginal(snapshotId, { ...page, bytes: new Uint8Array([1]) });
      expect(await records.original(snapshotId)).toEqual(page);
      expect(await records.original(id())).toBeUndefined();
    });

    it("lists only unfinished sessions", async () => {
      const records = await open();
      const session = {
        id: id(),
        matterId: id(),
        agent: "research",
        harness: "pi",
        input: "Do I file?",
        requestId: id(),
        done: false,
      };
      await records.saveSession(session);
      expect(await records.openSessions()).toContainEqual(session);
      expect(await records.session(session.id)).toEqual(session);
      await records.saveSession({ ...session, done: true });
      expect((await records.openSessions()).map((item) => item.id)).not.toContain(session.id);
    });
  });
}
