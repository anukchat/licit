import { describe, expect, it } from "vitest";
import { llmRewriter } from "./llm.ts";

const answering = (reply: object) =>
  ({ getModel: () => ({}), completeSimple: async () => reply }) as never;

const ref = { provider: "p", modelId: "m" };

describe("model rewriter", () => {
  it("gives the model's terms as one line", async () => {
    const models = answering({
      stopReason: "stop",
      content: [{ type: "text", text: "domestic service\nemployment taxes\n" }],
    });
    expect(await llmRewriter(models, ref).terms("hiring a nanny")).toBe(
      "domestic service employment taxes",
    );
  });

  it("fails when the model does, so the caller can fall back", async () => {
    const models = answering({ stopReason: "error", errorMessage: "quota", content: [] });
    await expect(llmRewriter(models, ref).terms("q")).rejects.toThrow("quota");
    const empty = answering({ stopReason: "stop", content: [] });
    await expect(llmRewriter(empty, ref).terms("q")).rejects.toThrow("no terms");
  });
});
