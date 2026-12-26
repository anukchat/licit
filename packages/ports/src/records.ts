import type { Answer, Matter, SessionRecord, Snapshot } from "@lecit/domain";

export interface Records {
  saveSnapshot(snapshot: Snapshot): Promise<void>;
  snapshot(id: string): Promise<Snapshot | undefined>;
  latestSnapshot(sourceId: string): Promise<Snapshot | undefined>;
  saveMatter(matter: Matter): Promise<void>;
  matter(id: string): Promise<Matter | undefined>;
  matters(): Promise<Matter[]>;
  saveAnswer(answer: Answer): Promise<void>;
  answer(matterId: string): Promise<Answer | undefined>;
  saveSession(session: SessionRecord): Promise<void>;
  session(id: string): Promise<SessionRecord | undefined>;
  openSessions(): Promise<SessionRecord[]>;
}
