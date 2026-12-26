import { createModels } from "@earendil-works/pi-ai/models";
import { fauxAssistantMessage, fauxProvider } from "@earendil-works/pi-ai/providers/faux";
import { describe, expect, it } from "vitest";
import { llmChecker } from "./llm.ts";

function checker(reply: string) {
  const faux = fauxProvider();
  faux.setResponses([fauxAssistantMessage(reply), fauxAssistantMessage(reply)]);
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

  it("asks whether a later law replaces what the statement relies on", async () => {
    expect(await checker("YES").replaces("A.", "B.")).toBe(true);
    expect(await checker("NO").replaces("A.", "B.")).toBe(false);
  });
});
