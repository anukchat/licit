import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createModels } from "@earendil-works/pi-ai/models";
import {
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
} from "@earendil-works/pi-ai/providers/faux";
import { NodeExecutionEnv } from "@earendil-works/pi-durable/env/node";
import { defineTool } from "@lecit/ports";
import { describeSessionHost, type OpenHost, type Seen } from "@lecit/ports/testing";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { piHost } from "./pi.ts";

const made: string[] = [];
const directory = () => {
  const path = mkdtempSync(join(tmpdir(), "lecit-"));
  made.push(path);
  return path;
};
afterAll(() => {
  for (const path of made) rmSync(path, { recursive: true, force: true });
});

type Message = { role: string; content: string | { type: string; text?: string }[] };
const text = ({ content }: Message) =>
  typeof content === "string" ? content : content.map((part) => part.text ?? "").join("");

const open: OpenHost = async (where, agents, script) => {
  const faux = fauxProvider();
  faux.setResponses(
    Array.from({ length: 1000 }, () => (context) => {
      const messages = context.messages as Message[];
      const of = (role: string) => messages.filter((message) => message.role === role).map(text);
      const seen: Seen = { inputs: of("user"), toolResults: of("toolResult") };
      const step = script(seen);
      return "text" in step
        ? fauxAssistantMessage(step.text)
        : fauxAssistantMessage([fauxToolCall(step.call, step.args)], { stopReason: "toolUse" });
    }),
  );
  const models = createModels();
  models.setProvider(faux.provider);
  const { provider, id } = faux.getModel();
  return piHost({ directory: where, agents, models, model: { provider, modelId: id } });
};

describeSessionHost("pi-durable", directory, open);

describe("pi-durable time limit", () => {
  it("stops a turn that runs too long", async () => {
    const faux = fauxProvider();
    faux.setResponses(
      Array.from({ length: 1000 }, () =>
        fauxAssistantMessage([fauxToolCall("wait", {})], { stopReason: "toolUse" }),
      ),
    );
    const models = createModels();
    models.setProvider(faux.provider);
    const { provider, id } = faux.getModel();
    const wait = defineTool({
      name: "wait",
      description: "Waits a moment.",
      parameters: z.object({}),
      repeatable: true,
      execute: async () => {
        await new Promise((done) => setTimeout(done, 50));
        return { output: "ok" };
      },
    });
    const host = piHost({
      directory: directory(),
      agents: { slow: { instructions: "Test.", tools: [wait] } },
      models,
      model: { provider, modelId: id },
      turnMs: 150,
    });
    const turn = { sessionId: "s", agent: "slow", input: "go", requestId: "r" };
    expect(await host.send(turn)).toEqual({ status: "failed", reason: "time_limit" });
    await host.close();
  });
});

describe("pi-durable with a computer", () => {
  it.each([
    ["gives the agent its shell", true, "from-the-shell"],
    ["offers no shell to an agent without one", false, "not available"],
  ])("%s", async (_, computer, expected) => {
    const faux = fauxProvider();
    let result = "";
    faux.setResponses([
      fauxAssistantMessage([fauxToolCall("bash", { command: "echo from-the-shell" })], {
        stopReason: "toolUse",
      }),
      (context) => {
        const messages = context.messages as Message[];
        result = text(
          messages.filter((message) => message.role === "toolResult").at(-1) as Message,
        );
        return fauxAssistantMessage("done");
      },
    ]);
    const models = createModels();
    models.setProvider(faux.provider);
    const { provider, id } = faux.getModel();
    const where = directory();
    const host = piHost({
      directory: where,
      agents: { shell: { instructions: "Test.", tools: [], computer } },
      models,
      model: { provider, modelId: id },
      computer: new NodeExecutionEnv({ cwd: where }),
    });
    await host.send({ sessionId: "s", agent: "shell", input: "go", requestId: "r" });
    await host.close();
    expect(result).toContain(expected);
  });
});
