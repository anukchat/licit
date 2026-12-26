import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/chord/context";
import type { Models } from "@earendil-works/pi-ai/models";
import {
  AssistantEntry,
  createRegistry,
  defineExtension,
  defineTool,
  Harness,
  type ModelRef,
} from "@earendil-works/pi-durable";
import type { ExecutionEnv } from "@earendil-works/pi-durable/env";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import { CodingTools } from "@earendil-works/pi-durable/tools";
import type { Agent, Outcome, Progress, SessionHost, Turn } from "@lecit/ports";
import { z } from "zod";

export type PiHostOptions = {
  directory: string;
  agents: Record<string, Agent>;
  models: Models;
  model: ModelRef;
  /** Tool rounds one turn may take before it fails. */
  maxTurns?: number;
  /** Wall-clock time one turn may take before it is stopped. */
  turnMs?: number;
  /** Where shell and file tools run, for agents that ask for a computer. */
  computer?: ExecutionEnv;
};

type Session = { harness: Promise<Harness>; users: number; listeners: Set<(p: Progress) => void> };

/** One SQLite file per session, opened only while a turn needs it. */
export function piHost(options: PiHostOptions): SessionHost {
  const sessions = new Map<string, Session>();

  async function open(sessionId: string, agent: Agent, session: () => Session) {
    const registry = createRegistry();
    const tools = agent.tools.map((tool) =>
      defineTool({
        name: tool.name,
        description: tool.description,
        parameters: z.toJSONSchema(tool.parameters),
        replay: tool.repeatable ? "safe" : "unsafe",
        async execute(args, _api, { abortSignal }) {
          const call = randomUUID();
          const tell = (progress: Progress) => {
            for (const listener of session().listeners) listener(progress);
          };
          tell({ type: "tool", call, name: tool.name, args });
          const result = await tool.execute(tool.parameters.parse(args), {
            sessionId,
            signal: abortSignal ?? new AbortController().signal,
          });
          if (result.view) tell({ type: "result", call, view: result.view });
          return {
            output: [{ type: "text", text: result.output }],
            ...(result.endTurn && { control: { terminate: true } }),
          };
        },
      }),
    );
    registry.install(defineExtension({ name: "lecit", tools }));
    const computer = agent.computer ? options.computer : undefined;
    if (computer) registry.install(CodingTools);
    await mkdir(options.directory, { recursive: true });
    const storage = await openNodeSqliteStorage(join(options.directory, `${sessionId}.sqlite`));
    return Harness.open(
      storage,
      { models: options.models, registry, ...(computer && { env: () => computer }) },
      context,
    );
  }

  function acquire({ sessionId, agent: name }: Turn) {
    const agent = options.agents[name];
    if (!agent) throw new Error(`Unknown agent ${name}`);
    let session = sessions.get(sessionId);
    if (!session) {
      const created: Session = {
        users: 0,
        listeners: new Set(),
        harness: open(sessionId, agent, () => created),
      };
      sessions.set(sessionId, created);
      session = created;
    }
    session.users++;
    return { session, agent };
  }

  async function release(sessionId: string, session: Session) {
    if (--session.users > 0 || sessions.get(sessionId) !== session) return;
    sessions.delete(sessionId);
    await (await session.harness).close(context);
  }

  async function run(harness: Harness, agent: Agent, turn: Turn): Promise<Outcome> {
    const root = await harness.root(context);
    await root.configure(
      {
        model: options.model,
        instructions: agent.instructions,
        maxTurns: options.maxTurns ?? 30,
      },
      context,
    );
    harness.resume();
    const submission = await root.submit(
      { type: "input", content: turn.input, requestId: turn.requestId },
      context,
    );
    let late = false;
    const timer = setTimeout(
      () => {
        late = true;
        root.abort(context).catch(() => {});
      },
      options.turnMs ?? 10 * 60_000,
    );
    const settled = await submission.wait(context).finally(() => clearTimeout(timer));
    if (late && settled.status !== "done") return { status: "failed", reason: "time_limit" };
    if (settled.status !== "done" || settled.type !== "input") {
      return { status: "failed", reason: settled.reason ?? "unanswered" };
    }
    const entry = await root.commit((tx) => tx.entry(AssistantEntry, settled.answer), context);
    const message = entry?.model?.[0];
    const parts = message?.role === "assistant" ? message.content : [];
    const text = parts.map((part) => (part.type === "text" ? part.text : "")).join("");
    return { status: "done", text };
  }

  return {
    harness: "pi-durable",
    async send(turn, onProgress) {
      const { session, agent } = acquire(turn);
      if (onProgress) session.listeners.add(onProgress);
      try {
        return await run(await session.harness, agent, turn);
      } finally {
        if (onProgress) session.listeners.delete(onProgress);
        await release(turn.sessionId, session);
      }
    },
    async close() {
      const open = [...sessions.values()];
      sessions.clear();
      await Promise.all(open.map(async (session) => (await session.harness).close(context)));
    },
  };
}
