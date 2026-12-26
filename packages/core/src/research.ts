import type { Entry, Matter } from "@lecit/domain";
import type { Records, SessionHost } from "@lecit/ports";
import { updateMatter } from "./matters.ts";

export const RESEARCH_AGENT = "research";

export type ResearchOptions = {
  records: Records;
  host: SessionHost;
  onError?: (error: unknown) => void;
  today?: () => string;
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

// A model sometimes writes its reply instead of calling a tool, and nobody would see it.
const NUDGE =
  "Your reply was not shown. Call submit_answer with cited claims, or ask_user if you need a fact from the user.";

/** The question a plain-text reply ends on, if it ends on one. */
const asked = (reply: string) => {
  const last = reply.trim().split("\n").at(-1)?.trim() ?? "";
  return last.endsWith("?") ? last : undefined;
};

const STOPPED: Record<string, string> = {
  time_limit: "It took too long and was stopped.",
  turn_limit: "It took too many steps and was stopped.",
};

export function createResearch(options: ResearchOptions): Research {
  const { records, host, today } = options;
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
      const send = (input: string, requestId: string) =>
        host.send({ sessionId: session.id, agent: session.agent, input, requestId }, (progress) => {
          const entry: Entry =
            progress.type === "tool"
              ? {
                  type: "tool",
                  id: progress.call ?? crypto.randomUUID(),
                  name: progress.name,
                  args: progress.args,
                }
              : { ...progress, id: `${progress.call}:view` };
          written = written.then(() => record(matterId, entry)).catch(options.onError);
        });
      const dated = today ? `${session.input}\n\nToday is ${today()}.` : session.input;
      let outcome = await send(dated, session.requestId);
      const unheard = async () =>
        (await records.matter(matterId))?.status === "researching" &&
        (await records.answer(matterId))?.createdAt === earlier;
      if (outcome.status === "done" && (await unheard())) {
        outcome = await send(NUDGE, `${session.requestId}-nudge`);
      }
      await written;
      const question = outcome.status === "done" && (await unheard()) && asked(outcome.text);
      if (question) {
        const call = { type: "tool" as const, id: crypto.randomUUID(), name: "ask_user" };
        await record(matterId, { ...call, args: { question } });
        await updateMatter(records, matterId, { status: "needs_input", note: question });
      }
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
