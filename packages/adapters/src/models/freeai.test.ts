import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createModels } from "@earendil-works/pi-ai/models";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { freeaiProvider } from "./freeai.ts";

const seen: { authorization?: string; body?: Record<string, unknown> } = {};
const server = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  if (request.headers.authorization) seen.authorization = request.headers.authorization;
  seen.body = JSON.parse(Buffer.concat(chunks).toString());
  const delta = {
    tool_calls: [{ index: 0, id: "c1", function: { name: "lookup", arguments: '{"q":"x"}' } }],
  };
  const chunk = { id: "1", model: "m", choices: [{ index: 0, delta, finish_reason: null }] };
  const end = { ...chunk, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }] };
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(
    `data: ${JSON.stringify(chunk)}\n\ndata: ${JSON.stringify(end)}\n\ndata: [DONE]\n\n`,
  );
});

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  vi.stubEnv("FREEAI_API_KEY", "test-token");
});
afterAll(() => {
  vi.unstubAllEnvs();
  server.close();
});

describe("freeaiProvider", () => {
  it("calls a tool through the OpenAI-compatible endpoint with the token", async () => {
    const { port } = server.address() as AddressInfo;
    const models = createModels();
    models.setProvider(freeaiProvider("some/model:free", `http://127.0.0.1:${port}/api/v1`));
    const model = models.getModel("freeai", "some/model:free");
    if (!model) throw new Error("not registered");
    const reply = await models.completeSimple(model, {
      systemPrompt: "Test.",
      messages: [{ role: "user", content: "go", timestamp: 0 }],
    });
    expect(reply.content).toMatchObject([
      { type: "toolCall", name: "lookup", arguments: { q: "x" } },
    ]);
    expect(seen.authorization).toBe("Bearer test-token");
    expect(seen.body).toMatchObject({ model: "some/model:free" });
    expect(JSON.stringify(seen.body)).not.toContain('"developer"');
  });
});
