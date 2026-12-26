import type { Answer, Entry, Matter, SessionRecord, Snapshot } from "@lecit/domain";
import type { Fetched, Records } from "@lecit/ports";

export function memoryRecords(): Records {
  const snapshots = new Map<string, Snapshot>();
  const matters = new Map<string, Matter>();
  const answers = new Map<string, Answer>();
  const sessions = new Map<string, SessionRecord>();
  const logs = new Map<string, Entry[]>();
  const originals = new Map<string, Fetched>();
  return {
    saveSnapshot: async (snapshot) => void snapshots.set(snapshot.id, snapshot),
    snapshot: async (id) => snapshots.get(id),
    latestSnapshot: async (sourceId) =>
      [...snapshots.values()]
        .filter((snapshot) => snapshot.sourceId === sourceId)
        .sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))[0],
    saveOriginal: async (snapshotId, document) => {
      if (!originals.has(snapshotId)) originals.set(snapshotId, document);
    },
    original: async (snapshotId) => originals.get(snapshotId),
    saveMatter: async (matter) => void matters.set(matter.id, matter),
    matter: async (id) => matters.get(id),
    matters: async () =>
      [...matters.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    saveAnswer: async (answer) => void answers.set(answer.matterId, answer),
    answer: async (matterId) => answers.get(matterId),
    addEntry: async (matterId, entry) =>
      void logs.set(matterId, [...(logs.get(matterId) ?? []), entry]),
    entries: async (matterId) => logs.get(matterId) ?? [],
    saveSession: async (session) => void sessions.set(session.id, session),
    session: async (id) => sessions.get(id),
    openSessions: async () => [...sessions.values()].filter((session) => !session.done),
  };
}
