import type { Answer, Matter, SessionRecord, Snapshot } from "@lecit/domain";
import type { Records, SessionHost, SupportChecker, Tool } from "@lecit/ports";
import { describe, expect, it } from "vitest";
import { researchAgent } from "./agent.ts";
import { createResearch } from "./research.ts";

// A plain map store keeps core free of adapter imports.
function records(): Records {
  const snapshots = new Map<string, Snapshot>();
  const matters = new Map<string, Matter>();
  const answers = new Map<string, Answer>();
  const sessions = new Map<string, SessionRecord>();
  return {
    saveSnapshot: async (item) => void snapshots.set(item.id, item),
    snapshot: async (id) => snapshots.get(id),
    latestSnapshot: async (sourceId) =>
      [...snapshots.values()].filter((item) => item.sourceId === sourceId).at(-1),
    saveMatter: async (item) => void matters.set(item.id, item),
    matter: async (id) => matters.get(id),
    matters: async () => [...matters.values()],
    saveAnswer: async (item) => void answers.set(item.matterId, item),
    answer: async (id) => answers.get(id),
    saveSession: async (item) => void sessions.set(item.id, item),
    session: async (id) => sessions.get(id),
    openSessions: async () => [...sessions.values()].filter((item) => !item.done),
  };
}

type Call = (name: string, args: unknown) => Promise<string>;

function host(plan: (call: Call, input: string) => Promise<void>, tools: Tool[]): SessionHost {
  return {
    harness: "scripted",
    async send({ sessionId, input }) {
      const context = { sessionId, signal: new AbortController().signal };
      await plan(async (name, args) => {
        const tool = tools.find((item) => item.name === name);
        if (!tool) throw new Error(name);
        return (await tool.execute(tool.parameters.parse(args), context)).output;
      }, input);
      return { status: "done", text: "" };
    },
    close: async () => {},
  };
}

function setup(plan: (call: Call, input: string) => Promise<void>, supported = true) {
  const store = records();
  const checker: SupportChecker = { supports: async () => supported };
  const agent = researchAgent({
    records: store,
    catalogue: [{ id: "law", title: "Law", url: "https://example.test", layer: "statute" }],
    connector: { fetch: async () => ({ bytes: new Uint8Array(), contentType: "text/html" }) },
    parser: { parse: async () => [{ id: "B1", text: "The threshold is $2,000." }] },
    checker,
  });
  const research = createResearch({ records: store, host: host(plan, agent.tools) });
  return { store, research };
}

const answerWith = async (call: Call, text: string) => {
  const found = await call("search_source", { sourceId: "law", query: "threshold" });
  const snapshotId = /snapshot (\S+)/.exec(found)?.[1];
  return call("submit_answer", {
    claims: [{ text, citations: [{ snapshotId, blockIds: ["B1"] }] }],
  });
};

describe("research", () => {
  it("saves a checked answer and marks the matter answered", async () => {
    const { store, research } = setup(async (call) => {
      await answerWith(call, "The threshold is $2,000.");
    });
    const { matter, settled } = await research.ask("What is the threshold?");
    await settled;
    expect(await store.matter(matter.id)).toMatchObject({ status: "answered" });
    expect((await store.answer(matter.id))?.claims[0]).toMatchObject({ status: "supported" });
    expect(await store.openSessions()).toEqual([]);
  });

  it("tells the model what failed and notes an answer left unchecked", async () => {
    let reply = "";
    const { store, research } = setup(async (call) => {
      reply = await answerWith(call, "The threshold is $2,000.");
    }, false);
    const { matter, settled } = await research.ask("What is the threshold?");
    await settled;
    expect(reply).toContain("does not support");
    expect(await store.matter(matter.id)).toMatchObject({
      status: "answered",
      note: "Some statements could not be checked.",
    });
  });

  it("waits for the user, then continues in the same session", async () => {
    const inputs: string[] = [];
    const { store, research } = setup(async (call, input) => {
      inputs.push(input);
      if (inputs.length === 1) await call("ask_user", { question: "Which year?" });
      else await answerWith(call, "The threshold is $2,000.");
    });
    const { matter, settled } = await research.ask("What is the threshold?");
    await settled;
    expect(await store.matter(matter.id)).toMatchObject({
      status: "needs_input",
      note: "Which year?",
    });
    await (await research.reply(matter.id, "2026")).settled;
    expect(inputs).toEqual(["What is the threshold?", "2026"]);
    expect(await store.matter(matter.id)).toMatchObject({ status: "answered" });
  });

  it("marks a matter failed when the turn ends without an answer", async () => {
    const { store, research } = setup(async () => {});
    const { matter, settled } = await research.ask("What is the threshold?");
    await settled;
    expect(await store.matter(matter.id)).toMatchObject({ status: "failed" });
  });

  it("shows a crashed turn as failed and keeps it to send again", async () => {
    const { store, research } = setup(async () => {
      throw new Error("disk full");
    });
    const { matter, settled } = await research.ask("What is the threshold?");
    await settled;
    expect(await store.matter(matter.id)).toMatchObject({ status: "failed", note: "disk full" });
    expect(await store.openSessions()).toHaveLength(1);
  });

  it("sends an interrupted turn again after a restart", async () => {
    const { store, research } = setup(async (call) => {
      await answerWith(call, "The threshold is $2,000.");
    });
    await store.saveMatter({
      id: "m1",
      question: "Threshold?",
      status: "researching",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    await store.saveSession({
      id: "m1",
      matterId: "m1",
      agent: "research",
      harness: "scripted",
      input: "Threshold?",
      requestId: "r1",
      done: false,
    });
    await research.resume();
    expect(await store.matter("m1")).toMatchObject({ status: "answered" });
  });
});
