import type { SessionHost, SupportChecker, Tool } from "@lecit/ports";
import { describe, expect, it } from "vitest";
import { researchAgent } from "./agent.ts";
import { createResearch } from "./research.ts";
import { mapRecords } from "./testing.ts";

const REPLACING = [true, undefined, true] as const;

type Call = (name: string, args: unknown) => Promise<string>;

function host(
  plan: (call: Call, input: string) => Promise<void>,
  tools: Tool[],
  stopped?: string,
): SessionHost {
  return {
    harness: "scripted",
    async send({ sessionId, input }, onProgress) {
      const context = { sessionId, signal: new AbortController().signal };
      await plan(async (name, args) => {
        const tool = tools.find((item) => item.name === name);
        if (!tool) throw new Error(name);
        onProgress?.({ type: "tool", name, args });
        return (await tool.execute(tool.parameters.parse(args), context)).output;
      }, input);
      if (stopped) return { status: "failed", reason: stopped };
      return { status: "done", text: "" };
    },
    close: async () => {},
  };
}

function setup(
  plan: (call: Call, input: string) => Promise<void>,
  supported = true,
  stopped?: string,
  replacing = false,
) {
  const store = mapRecords();
  const checker: SupportChecker = {
    supports: async () => supported,
    replaces: async () => true,
  };
  const agent = researchAgent({
    records: store,
    catalogue: [{ id: "law", title: "Law", url: "https://example.test", layer: "statute" }],
    connector: { fetch: async () => ({ bytes: new Uint8Array(), contentType: "text/html" }) },
    parser: {
      parse: async () => [
        {
          id: "B1",
          text: replacing ? "The threshold is $2,000 in 2026." : "The threshold is $2,000.",
        },
      ],
      annotate: async () => "",
    },
    checker,
    amendments: async (figure) =>
      replacing && figure === "$2,000"
        ? [
            {
              text: "Section 1 is amended by striking ``$2,000'' and inserting ``$3,000''.",
              applies: "shall apply to payments made after December 31, 2025.",
            },
          ]
        : [],
  });
  const research = createResearch({ records: store, host: host(plan, agent.tools, stopped) });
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

  it("keeps researching while the agent is still fixing its answer", async () => {
    let during: string | undefined;
    const { store, research } = setup(async (call) => {
      await answerWith(call, "The threshold is $2,000.");
      during = (await store.matter("m1"))?.status;
    }, false);
    await (await research.ask("Threshold?", { matterId: "m1", entryId: "u1" })).settled;
    expect(during).toBe("researching");
    expect(await store.matter("m1")).toMatchObject({ status: "answered" });
  });

  it("checks a claim against what the user told us", async () => {
    const { store, research } = setup(async (call) => {
      await answerWith(call, "A $1,500 payment is below the $2,000 threshold.");
    });
    const { matter, settled } = await research.ask("I paid $1,500. Do I file?");
    await settled;
    expect((await store.answer(matter.id))?.claims[0]).toMatchObject({ status: "supported" });
  });

  it("says in plain words why a turn was stopped", async () => {
    const { store, research } = setup(async () => {}, true, "time_limit");
    const { matter, settled } = await research.ask("What is the threshold?");
    await settled;
    expect(await store.matter(matter.id)).toMatchObject({
      status: "failed",
      note: "It took too long and was stopped.",
    });
  });

  it("rejects an amount a later law replaced, when the model agrees it governs", async () => {
    const { store, research } = setup(
      async (call) => {
        await answerWith(call, "The threshold is $2,000 in 2026.");
      },
      ...REPLACING,
    );
    const first = await research.ask("What is the threshold?");
    await first.settled;
    expect((await store.answer(first.matter.id))?.claims[0]?.problems).toEqual([
      "A newer law changed $2,000 to $3,000 for payments after 2025.",
    ]);
  });

  it("shows a question the model typed instead of asking with its tool", async () => {
    const { store } = setup(async () => {});
    const host: SessionHost = {
      harness: "scripted",
      send: async () => ({ status: "done", text: "I need one fact.\nWhich tax year was it?" }),
      close: async () => {},
    };
    const research = createResearch({ records: store, host });
    const { matter, settled } = await research.ask("Do I file?");
    await settled;
    expect(await store.matter(matter.id)).toMatchObject({
      status: "needs_input",
      note: "Which tax year was it?",
    });
    expect((await store.entries(matter.id)).at(-1)).toMatchObject({
      name: "ask_user",
      args: { question: "Which tax year was it?" },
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

  it("keeps what was asked and done, in order, and tells listeners", async () => {
    const { store, research } = setup(async (call) => {
      await answerWith(call, "The threshold is $2,000.");
    });
    const seen: string[] = [];
    research.listen("m1", (change) => seen.push(change === "settled" ? change : change.type));
    await (await research.ask("Threshold?", { matterId: "m1", entryId: "u1" })).settled;
    const entries = await store.entries("m1");
    expect(entries[0]).toEqual({ type: "user", id: "u1", text: "Threshold?" });
    expect(entries.map((e) => (e.type === "tool" ? e.name : e.type))).toEqual([
      "user",
      "search_source",
      "submit_answer",
    ]);
    expect(seen).toEqual(["user", "tool", "tool", "settled"]);
  });

  it("marks a turn started by a source change apart from the user's words", async () => {
    const { store, research } = setup(async (call) => {
      await answerWith(call, "The threshold is $2,000.");
    });
    const { matter, settled } = await research.ask("Threshold?");
    await settled;
    await (await research.reply(matter.id, "A source changed.", { from: "watch" })).settled;
    expect((await store.entries(matter.id)).filter((e) => e.type !== "tool")).toMatchObject([
      { type: "user" },
      { type: "recheck", text: "A source changed." },
    ]);
  });

  it("accepts a citation that names the source but not the saved version", async () => {
    const { store, research } = setup(async (call) => {
      await call("search_source", { sourceId: "law", query: "threshold" });
      await call("submit_answer", {
        claims: [
          {
            text: "The threshold is $2,000.",
            citations: [{ snapshotId: "law", blockIds: ["B1"] }],
          },
        ],
      });
    });
    const { matter, settled } = await research.ask("What is the threshold?");
    await settled;
    const [claim] = (await store.answer(matter.id))?.claims ?? [];
    expect(claim).toMatchObject({ status: "supported", problems: [] });
    expect(claim?.quotes[0]?.snapshotId).toMatch(/^law@/);
    expect(claim?.citations[0]?.snapshotId).toMatch(/^law@/);
  });

  it("keeps the page it read, so passages can be shown on it", async () => {
    const { store, research } = setup(async (call) => {
      await answerWith(call, "The threshold is $2,000.");
    });
    const { matter, settled } = await research.ask("What is the threshold?");
    await settled;
    const quote = (await store.answer(matter.id))?.claims[0]?.quotes[0];
    expect(await store.original(quote?.snapshotId ?? "")).toMatchObject({
      contentType: "text/html",
    });
  });
});

describe("research agent instructions", () => {
  const options = {
    records: mapRecords(),
    catalogue: [],
    connector: { fetch: async () => ({ bytes: new Uint8Array(), contentType: "text/html" }) },
    parser: { parse: async () => [], annotate: async () => "" },
    checker: { supports: async () => true, replaces: async () => false },
  };
  const library = {
    put: async () => {},
    search: async () => [],
    get: async () => ({ under: [], citedBy: [], citedByTotal: 0 }),
    sections: async () => [],
  };

  it("are about any question the library covers, not only the listed sources' subject", () => {
    const { instructions } = researchAgent({ ...options, library });
    expect(instructions).toContain("search_library");
    expect(instructions).not.toContain("Form 1099");
    expect(instructions).toContain("first claim answers the question");
  });

  it("stay with information returns when there is no library", () => {
    expect(researchAgent(options).instructions).toContain("Form 1099");
  });
});

describe("a turn", () => {
  const scripted = (turn: (input: string, n: number) => Promise<void>) => {
    const inputs: string[] = [];
    const host: SessionHost = {
      harness: "scripted",
      async send({ input }) {
        inputs.push(input);
        await turn(input, inputs.length);
        return { status: "done", text: "Which year?" };
      },
      close: async () => {},
    };
    return { host, inputs };
  };

  it("is told today's date, and the user's words are kept as they were typed", async () => {
    const records = mapRecords();
    const { host, inputs } = scripted(async () => {});
    const research = createResearch({ records, host, today: () => "2026-12-26" });
    const { matter, settled } = await research.ask("Must I file this year?");
    await settled;
    expect(inputs[0]).toBe("Must I file this year?\n\nToday is 2026-12-26.");
    expect((await records.entries(matter.id))[0]).toMatchObject({ text: "Must I file this year?" });
  });

  it("is asked once more to use a tool when the model just replies in text", async () => {
    const records = mapRecords();
    let id = "";
    const { host, inputs } = scripted(async (_, n) => {
      const matter = await records.matter(id);
      if (n === 2 && matter) await records.saveMatter({ ...matter, status: "needs_input" });
    });
    const research = createResearch({ records, host });
    const started = await research.ask("q");
    id = started.matter.id;
    await started.settled;
    expect(inputs).toHaveLength(2);
    expect(inputs[1]).toContain("submit_answer");
    expect((await records.matter(id))?.status).toBe("needs_input");
  });
});
