import type { Answer, Entry, Matter, SessionRecord, Snapshot } from "@lecit/domain";
import type { Fetched, Records } from "@lecit/ports";

/** A plain map store keeps core tests free of adapter imports. */
export function mapRecords(): Records {
  const snapshots = new Map<string, Snapshot>();
  const matters = new Map<string, Matter>();
  const answers = new Map<string, Answer>();
  const sessions = new Map<string, SessionRecord>();
  const logs = new Map<string, Entry[]>();
  const originals = new Map<string, Fetched>();
  return {
    saveSnapshot: async (item) => void snapshots.set(item.id, item),
    snapshot: async (id) => snapshots.get(id),
    latestSnapshot: async (sourceId) =>
      [...snapshots.values()].filter((item) => item.sourceId === sourceId).at(-1),
    saveOriginal: async (snapshotId, document) => {
      if (!originals.has(snapshotId)) originals.set(snapshotId, document);
    },
    original: async (snapshotId) => originals.get(snapshotId),
    saveMatter: async (item) => void matters.set(item.id, item),
    matter: async (id) => matters.get(id),
    matters: async () => [...matters.values()],
    saveAnswer: async (item) => void answers.set(item.matterId, item),
    answer: async (id) => answers.get(id),
    addEntry: async (matterId, entry) =>
      void logs.set(matterId, [...(logs.get(matterId) ?? []), entry]),
    entries: async (matterId) => logs.get(matterId) ?? [],
    saveSession: async (item) => void sessions.set(item.id, item),
    session: async (id) => sessions.get(id),
    openSessions: async () => [...sessions.values()].filter((item) => !item.done),
  };
}
