import { memoryRecords } from "@lecit/adapters";
import { createResearch } from "@lecit/core";
import type { SessionHost } from "@lecit/ports";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";

function setup() {
  const records = memoryRecords();
  const inputs: string[] = [];
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const host: SessionHost = {
    harness: "scripted",
    async send({ input }, onProgress) {
      inputs.push(input);
      onProgress?.({ type: "tool", name: "search_source", args: { query: "threshold" } });
      if (input === "Wait") await held;
      return { status: "failed", reason: "no model" };
    },
    close: async () => {},
  };
  const research = createResearch({ records, host });
  const app = createApp({ records, research, catalogue: [], checkNow: async () => {} });
  const call = (route: "run" | "connect", threadId: string, messages: unknown[]) =>
    app.request(`/api/copilotkit/agent/research/${route}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://elsewhere.test" },
      body: JSON.stringify({
        threadId,
        runId: crypto.randomUUID(),
        messages,
        tools: [],
        context: [],
        state: {},
        forwardedProps: {},
      }),
    });
  return { records, inputs, release, call };
}

const events = async (response: Response) =>
  (await response.text())
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => JSON.parse(line.slice(5)));

const user = (content: string) => ({ id: crypto.randomUUID(), role: "user", content });

describe("the agent over AG-UI", () => {
  it("opens a matter for a new thread and streams each step and the outcome", async () => {
    const { records, inputs, call } = setup();
    const threadId = crypto.randomUUID();
    const stream = await events(await call("run", threadId, [user("Do I file?")]));
    expect(inputs).toEqual(["Do I file?"]);
    expect(await records.matter(threadId)).toMatchObject({ question: "Do I file?" });
    expect(stream.map((event) => event.type)).toEqual([
      "RUN_STARTED",
      "STATE_SNAPSHOT",
      "TOOL_CALL_START",
      "TOOL_CALL_ARGS",
      "TOOL_CALL_END",
      "STATE_SNAPSHOT",
      "TOOL_CALL_RESULT",
      "STATE_SNAPSHOT",
      "RUN_FINISHED",
    ]);
    expect(stream.at(-2).snapshot.matter).toMatchObject({ status: "failed", note: "no model" });
  });

  it("takes the next message as a reply and never repeats one it has", async () => {
    const { inputs, call } = setup();
    const threadId = crypto.randomUUID();
    const first = user("Do I file?");
    await events(await call("run", threadId, [first]));
    await events(await call("run", threadId, [first]));
    await events(await call("run", threadId, [first, user("For 2026")]));
    expect(inputs).toEqual(["Do I file?", "For 2026"]);
  });

  it("rejects a thread id that is not one of ours", async () => {
    const { inputs, call } = setup();
    const stream = await events(await call("run", "../../etc/passwd", [user("Hi")]));
    expect(stream.at(-1).type).toBe("RUN_ERROR");
    expect(inputs).toEqual([]);
  });

  it("replays a matter on reconnect and follows it while it is being researched", async () => {
    const { release, call, records } = setup();
    const threadId = crypto.randomUUID();
    const running = events(await call("run", threadId, [user("Wait")]));
    await expect.poll(async () => (await records.entries(threadId)).length).toBe(2);
    const joined = events(await call("connect", threadId, []));
    setTimeout(release, 20);
    const stream = await joined;
    await running;
    expect(stream[1].type).toBe("MESSAGES_SNAPSHOT");
    expect(stream[1].messages.map((message: { role: string }) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(stream.map((event) => event.type)).toContain("TOOL_CALL_RESULT");
    expect(stream.at(-1).type).toBe("RUN_FINISHED");
  });

  it("does not let another website read it", async () => {
    const { call } = setup();
    const response = await call("connect", crypto.randomUUID(), []);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("what a step found", () => {
  it("is sent to the screen as the step's result, live and on replay", async () => {
    const view = { kind: "matches" as const, items: [] };
    const host: SessionHost = {
      harness: "scripted",
      async send(_, onProgress) {
        onProgress?.({ type: "tool", call: "c1", name: "search_library", args: {} });
        onProgress?.({ type: "result", call: "c1", view });
        return { status: "failed", reason: "no model" };
      },
      close: async () => {},
    };
    const records = memoryRecords();
    const research = createResearch({ records, host });
    const app = createApp({ records, research, catalogue: [], checkNow: async () => {} });
    const threadId = crypto.randomUUID();
    const call = async (route: string, messages: unknown[]) =>
      events(
        await app.request(`/api/copilotkit/agent/research/${route}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            threadId,
            runId: crypto.randomUUID(),
            messages,
            tools: [],
            context: [],
            state: {},
            forwardedProps: {},
          }),
        }),
      );
    const live = await call("run", [user("Do I file?")]);
    const results = live.filter((event) => event.type === "TOOL_CALL_RESULT");
    expect(results).toMatchObject([{ toolCallId: "c1", content: JSON.stringify(view) }]);
    const replay = await call("connect", []);
    const messages = replay.find((event) => event.type === "MESSAGES_SNAPSHOT").messages;
    expect(messages.at(-1)).toMatchObject({ role: "tool", content: JSON.stringify(view) });
  });
});
