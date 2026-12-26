import type { Answer, Entry, Matter, SessionRecord, Snapshot } from "@lecit/domain";
import type { Fetched } from "./documents.ts";

export interface Records {
  saveSnapshot(snapshot: Snapshot): Promise<void>;
  snapshot(id: string): Promise<Snapshot | undefined>;
  latestSnapshot(sourceId: string): Promise<Snapshot | undefined>;
  /** The downloaded bytes a snapshot was read from; the first copy is kept. */
  saveOriginal(snapshotId: string, document: Fetched): Promise<void>;
  original(snapshotId: string): Promise<Fetched | undefined>;
  saveMatter(matter: Matter): Promise<void>;
  matter(id: string): Promise<Matter | undefined>;
  matters(): Promise<Matter[]>;
  saveAnswer(answer: Answer): Promise<void>;
  answer(matterId: string): Promise<Answer | undefined>;
  addEntry(matterId: string, entry: Entry): Promise<void>;
  entries(matterId: string): Promise<Entry[]>;
  saveSession(session: SessionRecord): Promise<void>;
  session(id: string): Promise<SessionRecord | undefined>;
  openSessions(): Promise<SessionRecord[]>;
}
