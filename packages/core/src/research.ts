import type { Entry, Matter } from "@lecit/domain";
import type { Records, SessionHost } from "@lecit/ports";
import { updateMatter } from "./matters.ts";

export const RESEARCH_AGENT = "research";

export type ResearchOptions = {
  records: Records;
  host: SessionHost;
  onError?: (error: unknown) => void;
};

export type Started = { matter: Matter; settled: Promise<void> };

/** An entry as it is added, then "settled" when the turn stops. */
export type Change = Entry | "settled";

export type Research = {
  ask(question: string, ids?: { matterId: string; entryId: string }): Promise<Started>;
  reply(
    matterId: string,
    text: string,
    options?: { entryId?: string; from?: "watch" },
  ): Promise<Started>;
  listen(matterId: string, listener: (change: Change) => void): () => void;
  resume(): Promise<void>;
};

const STOPPED: Record<string, string> = {
  time_limit: "It took too long and was stopped.",
  turn_limit: "It took too many steps and was stopped.",
};

export function createResearch(options: ResearchOptions): Research {
  const { records, host } = options;
  const listeners = new Map<string, Set<(change: Change) => void>>();

  const tell = (matterId: string, change: Change) => {
    for (const listener of listeners.get(matterId) ?? []) listener(change);
  };

  async function record(matterId: string, entry: Entry): Promise<void> {
    await records.addEntry(matterId, entry);
    tell(matterId, entry);
  }

  async function run(matterId: string): Promise<void> {
    let written: Promise<unknown> = Promise.resolve();
    const session = await records.session(matterId);
    if (!session) return;
    try {
      const earlier = (await records.answer(matterId))?.createdAt;
      const turn = {
        sessionId: session.id,
        agent: session.agent,
        input: session.input,
        requestId: session.requestId,
      };
      const outcome = await host.send(turn, ({ name, args }) => {
        const entry: Entry = { type: "tool", id: crypto.randomUUID(), name, args };
        written = written.then(() => record(matterId, entry)).catch(options.onError);
      });
      await written;
      const matter = await records.matter(matterId);
      if (matter?.status === "researching") {
        const answer = await records.answer(matterId);
        const reason = outcome.status === "failed" ? outcome.reason : undefined;
        const stopped = reason && (STOPPED[reason] ?? reason);
        await updateMatter(
          records,
          matterId,
          answer && answer.createdAt !== earlier
            ? { status: "answered", note: "Some statements could not be checked." }
            : { status: "failed", note: stopped ?? "Ended without an answer." },
        );
      }
    } catch (error) {
      // The session stays open, so the next start sends the turn again.
      options.onError?.(error);
      const note = error instanceof Error ? error.message : String(error);
      await updateMatter(records, matterId, { status: "failed", note });
      tell(matterId, "settled");
      return;
    }
    await records.saveSession({ ...session, done: true });
    tell(matterId, "settled");
  }

  async function start(matter: Matter, input: string): Promise<Started> {
    await records.saveSession({
      id: matter.id,
      matterId: matter.id,
      agent: RESEARCH_AGENT,
      harness: host.harness,
      input,
      requestId: crypto.randomUUID(),
      done: false,
    });
    return { matter, settled: run(matter.id) };
  }

  return {
    async ask(question, ids) {
      const matter: Matter = {
        id: ids?.matterId ?? crypto.randomUUID(),
        question,
        status: "researching",
        createdAt: new Date().toISOString(),
      };
      await records.saveMatter(matter);
      const id = ids?.entryId ?? crypto.randomUUID();
      await record(matter.id, { type: "user", id, text: question });
      return start(matter, question);
    },
    async reply(matterId, text, { entryId, from } = {}) {
      const matter = await records.matter(matterId);
      if (matter?.status === "researching")
        throw new Error("This matter is still being researched.");
      const next = await updateMatter(records, matterId, { status: "researching" });
      const type = from === "watch" ? "recheck" : "user";
      await record(matterId, { type, id: entryId ?? crypto.randomUUID(), text });
      return start(next, text);
    },
    listen(matterId, listener) {
      const set = listeners.get(matterId) ?? new Set();
      listeners.set(matterId, set.add(listener));
      return () => {
        set.delete(listener);
        if (set.size === 0) listeners.delete(matterId);
      };
    },
    async resume() {
      const open = await records.openSessions();
      await Promise.all(
        open.map(async ({ matterId }) => {
          await updateMatter(records, matterId, { status: "researching" });
          await run(matterId);
        }),
      );
    },
  };
}
