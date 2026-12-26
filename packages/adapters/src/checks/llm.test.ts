import { createModels } from "@earendil-works/pi-ai/models";
import { fauxAssistantMessage, fauxProvider } from "@earendil-works/pi-ai/providers/faux";
import { describe, expect, it } from "vitest";
import { llmChecker } from "./llm.ts";

function checker(reply: string) {
  const faux = fauxProvider();
  faux.setResponses([fauxAssistantMessage(reply)]);
  const models = createModels();
  models.setProvider(faux.provider);
  const { provider, id } = faux.getModel();
  return llmChecker(models, { provider, modelId: id });
}

describe("llmChecker", () => {
  it.each([
    ["YES", true],
    ["yes.", true],
    ["NO", false],
    ["I cannot tell", false],
  ])("reads %s", async (reply, supported) => {
    expect(await checker(reply).supports("A.", ["B."])).toBe(supported);
  });
});
