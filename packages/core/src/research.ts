import type { Matter } from "@lecit/domain";
import type { Records, SessionHost } from "@lecit/ports";
import { updateMatter } from "./matters.ts";

export const RESEARCH_AGENT = "research";

export type ResearchOptions = {
  records: Records;
  host: SessionHost;
  onError?: (error: unknown) => void;
  onStep?: (matterId: string, tool: string) => void;
};

export type Started = { matter: Matter; settled: Promise<void> };

export type Research = {
  ask(question: string): Promise<Started>;
  reply(matterId: string, text: string): Promise<Started>;
  resume(): Promise<void>;
};

export function createResearch(options: ResearchOptions): Research {
  const { records, host } = options;

  async function run(matterId: string): Promise<void> {
    const session = await records.session(matterId);
    if (!session) return;
    try {
      const turn = {
        sessionId: session.id,
        agent: session.agent,
        input: session.input,
        requestId: session.requestId,
      };
      const outcome = await host.send(turn, ({ name }) => options.onStep?.(matterId, name));
      const matter = await records.matter(matterId);
      if (matter?.status === "researching") {
        const note = outcome.status === "failed" ? outcome.reason : "Ended without an answer.";
        await updateMatter(records, matterId, { status: "failed", note });
      }
    } catch (error) {
      // The session stays open, so the next start sends the turn again.
      options.onError?.(error);
      const note = error instanceof Error ? error.message : String(error);
      await updateMatter(records, matterId, { status: "failed", note });
      return;
    }
    await records.saveSession({ ...session, done: true });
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
    async ask(question) {
      const matter: Matter = {
        id: crypto.randomUUID(),
        question,
        status: "researching",
        createdAt: new Date().toISOString(),
      };
      await records.saveMatter(matter);
      return start(matter, question);
    },
    async reply(matterId, text) {
      const matter = await records.matter(matterId);
      if (matter?.status === "researching")
        throw new Error("This matter is still being researched.");
      return start(await updateMatter(records, matterId, { status: "researching" }), text);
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
