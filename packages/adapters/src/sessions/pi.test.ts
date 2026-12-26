import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createModels } from "@earendil-works/pi-ai/models";
import {
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
} from "@earendil-works/pi-ai/providers/faux";
import { describeSessionHost, type OpenHost, type Seen } from "@lecit/ports/testing";
import { afterAll } from "vitest";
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
