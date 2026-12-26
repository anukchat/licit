import { AbstractAgent, type BaseEvent, EventType, type RunAgentInput } from "@ag-ui/client";
import {
  AgentRunner,
  type AgentRunnerConnectRequest,
  CopilotRuntime,
  createCopilotRuntimeHandler,
} from "@copilotkit/runtime/v2";
import { RESEARCH_AGENT, type Research } from "@lecit/core";
import type { Records } from "@lecit/ports";
import { EMPTY, type Observable, of } from "rxjs";
import { z } from "zod";
import { follow } from "./thread.ts";

type Agents = ConstructorParameters<typeof CopilotRuntime>[0]["agents"];

const ThreadId = z.uuid();
const Text = z.string().trim().min(1).max(4000);

const refuse = (message: string): Observable<BaseEvent> =>
  of({ type: EventType.RUN_ERROR, message });

/** The research agent as CopilotKit sees it: a thread is a matter. */
class ResearchAgent extends AbstractAgent {
  private readonly records: Records;
  private readonly research: Research;

  constructor(records: Records, research: Research) {
    super({ agentId: RESEARCH_AGENT });
    this.records = records;
    this.research = research;
  }

  override clone(): ResearchAgent {
    return new ResearchAgent(this.records, this.research);
  }

  run({ threadId, runId, messages }: RunAgentInput): Observable<BaseEvent> {
    const { records, research } = this;
    if (!ThreadId.safeParse(threadId).success) return refuse("Unknown matter.");
    const last = messages.findLast((message) => message.role === "user");
    const text = Text.safeParse(last?.content);
    if (!last || !text.success) return refuse("Write a message.");

    const begin = async () => {
      const entries = await records.entries(threadId);
      const matter = await records.matter(threadId);
      // A message we already have, or one sent mid-turn, only follows the turn.
      const known = entries.some((entry) => entry.id === last.id);
      if (!matter) await research.ask(text.data, { matterId: threadId, entryId: last.id });
      else if (!known && matter.status !== "researching") {
        await research.reply(threadId, text.data, { entryId: last.id });
      } else if (matter.status !== "researching") return false;
      return true;
    };
    return follow({ records, research, threadId, runId, replay: false, begin });
  }
}

/** History comes from our own records, so CopilotKit keeps none. */
class Runner extends AgentRunner {
  private readonly records: Records;
  private readonly research: Research;

  constructor(records: Records, research: Research) {
    super();
    this.records = records;
    this.research = research;
  }

  run({ agent, input }: Parameters<AgentRunner["run"]>[0]) {
    return agent.run(input);
  }

  connect({ threadId }: AgentRunnerConnectRequest): Observable<BaseEvent> {
    if (!ThreadId.safeParse(threadId).success) return EMPTY;
    const { records, research } = this;
    return follow({ records, research, threadId, runId: crypto.randomUUID(), replay: true });
  }

  async isRunning({ threadId }: { threadId: string }) {
    return (await this.records.matter(threadId))?.status === "researching";
  }

  // A turn cannot be cancelled yet; closing the screen only stops watching it.
  async stop() {
    return false;
  }
}

export function copilot(records: Records, research: Research) {
  // CopilotKit reports usage by default; questions here can be sensitive, so it is opt-in.
  process.env.COPILOTKIT_TELEMETRY_DISABLED ??= "true";
  const agents = { [RESEARCH_AGENT]: new ResearchAgent(records, research) };
  const runtime = new CopilotRuntime({
    // CopilotKit types its agents against its own copy of zod; the classes are the same.
    agents: agents as unknown as Agents,
    runner: new Runner(records, research),
  });
  // No CORS headers: the screen is served from the same origin.
  return createCopilotRuntimeHandler({ runtime, basePath: "/api/copilotkit" });
}
