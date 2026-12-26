import { createModels } from "@earendil-works/pi-ai/models";
import {
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
} from "@earendil-works/pi-ai/providers/faux";
import { describe, expect, it } from "vitest";
import { llmExtractor } from "./llm.ts";

function extractor(reply: Parameters<typeof fauxAssistantMessage>[0]) {
  const faux = fauxProvider();
  faux.setResponses([fauxAssistantMessage(reply)]);
  const models = createModels();
  models.setProvider(faux.provider);
  const { provider, id } = faux.getModel();
  return llmExtractor(models, { provider, modelId: id });
}

const piece = { id: "s1", context: [], text: "Payors shall file." };

describe("llmExtractor", () => {
  it("reads the record the model filled in", async () => {
    const record = {
      kind: "rule",
      facts: [{ quote: "Payors shall file.", fields: { who: "payor" } }],
      noRule: [],
    };
    const found = await extractor(fauxToolCall("record", record)).extract(piece);
    expect(found).toEqual(record);
  });

  it.each([
    ["only talks", "I think it is a rule."],
    ["fills the record wrongly", fauxToolCall("record", { kind: "nonsense" })],
  ])("fails when the model %s", async (_, reply) => {
    await expect(extractor(reply).extract(piece)).rejects.toThrow("no usable record");
  });

  it("gives up on a model that takes too long", async () => {
    const faux = fauxProvider();
    faux.setResponses([() => new Promise<never>(() => {})]);
    const models = createModels();
    models.setProvider(faux.provider);
    const { provider, id } = faux.getModel();
    const slow = llmExtractor(models, { provider, modelId: id }, { timeoutMs: 20 });
    await expect(slow.extract(piece)).rejects.toThrow("within 0.02 seconds");
  });
});
