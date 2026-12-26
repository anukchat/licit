import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type Agent, defineTool, type SessionHost } from "../session.ts";

export type Seen = { inputs: string[]; toolResults: string[] };
export type Step = { call: string; args: Record<string, string> } | { text: string };

/** A scripted model: a pure function of the conversation, so sessions can run in parallel. */
export type Script = (seen: Seen) => Step;

export type OpenHost = (
  directory: string,
  agents: Record<string, Agent>,
  script: Script,
) => Promise<SessionHost>;

const echoThenAnswer: Script = ({ inputs, toolResults }) => {
  const result = toolResults[inputs.length - 1];
  if (!result) return { call: "echo", args: { word: inputs.at(-1) ?? "" } };
  return { text: `${result} after ${inputs.length}` };
};

function agents(
  onEcho: (signal: AbortSignal) => Promise<void> = async () => {},
): Record<string, Agent> {
  const echo = defineTool({
    name: "echo",
    description: "Echo a word",
    parameters: z.object({ word: z.string() }),
    repeatable: true,
    async execute({ word }, { sessionId, signal }) {
      await onEcho(signal);
      return { output: `${sessionId}:${word}` };
    },
  });
  const stop = defineTool({
    name: "stop",
    description: "End the turn",
    parameters: z.object({}),
    repeatable: true,
    execute: async () => ({ output: "Stopped.", endTurn: true }),
  });
  return { test: { instructions: "Test.", tools: [echo, stop] } };
}

const turn = (sessionId: string, input: string) => ({
  sessionId,
  agent: "test",
  input,
  requestId: `${sessionId}-${input}`,
});

export function describeSessionHost(name: string, directory: () => string, open: OpenHost) {
  describe(`SessionHost: ${name}`, () => {
    it("runs tools for the right session and reports them", async () => {
      const host = await open(directory(), agents(), echoThenAnswer);
      const seen: string[] = [];
      const outcome = await host.send(turn("s1", "hi"), (step) => {
        if (step.type === "tool") seen.push(step.name);
      });
      expect(outcome).toEqual({ status: "done", text: "s1:hi after 1" });
      expect(seen).toEqual(["echo"]);
      await host.close();
    });

    it("keeps the conversation across a restart and never repeats a finished turn", async () => {
      const where = directory();
      let calls = 0;
      const counted = agents(async () => void calls++);
      const first = await open(where, counted, echoThenAnswer);
      await first.send(turn("s1", "one"));
      await first.close();

      const second = await open(where, counted, echoThenAnswer);
      expect(await second.send(turn("s1", "one"))).toEqual({
        status: "done",
        text: "s1:one after 1",
      });
      expect(await second.send(turn("s1", "two"))).toEqual({
        status: "done",
        text: "s1:two after 2",
      });
      expect(calls).toBe(2);
      await second.close();
    });

    it("finishes a turn that a shutdown interrupted", async () => {
      const where = directory();
      const started = Promise.withResolvers<void>();
      const first = await open(
        where,
        agents((signal) => {
          started.resolve();
          return new Promise((_, reject) => signal.addEventListener("abort", reject));
        }),
        echoThenAnswer,
      );
      const lost = first.send(turn("s1", "hi")).catch(() => "closed");
      await started.promise;
      await first.close();
      await lost;

      const second = await open(where, agents(), echoThenAnswer);
      expect(await second.send(turn("s1", "hi"))).toEqual({
        status: "done",
        text: "s1:hi after 1",
      });
      await second.close();
    });

    it("ends the turn when a tool asks for it", async () => {
      const host = await open(directory(), agents(), () => ({ call: "stop", args: {} }));
      expect(await host.send(turn("s1", "hi"))).toEqual({ status: "done", text: "" });
      await host.close();
    });

    it("runs many sessions at once without mixing them", async () => {
      const host = await open(directory(), agents(), echoThenAnswer);
      const ids = Array.from({ length: 200 }, (_, index) => `s${index}`);
      const outcomes = await Promise.all(ids.map((id) => host.send(turn(id, "hi"))));
      expect(outcomes).toEqual(ids.map((id) => ({ status: "done", text: `${id}:hi after 1` })));
      await host.close();
    }, 60_000);
  });
}
