import { memoryRecords } from "@lecit/adapters";
import type { Research } from "@lecit/core";
import type { Matter } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";

const matter: Matter = {
  id: "m1",
  question: "Threshold?",
  status: "researching",
  createdAt: "2026-01-01T00:00:00.000Z",
};

function app() {
  const records = memoryRecords();
  const research: Research = {
    ask: async (question) => {
      await records.saveMatter({ ...matter, question });
      return { matter: { ...matter, question }, settled: Promise.resolve() };
    },
    reply: async () => ({ matter, settled: Promise.resolve() }),
    resume: async () => {},
  };
  return createApp({ records, research, steps: new Map(), checkNow: async () => {} });
}

const post = (body: unknown) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

describe("api", () => {
  it("accepts a question and returns the matter", async () => {
    const api = app();
    const created = await api.request("/api/matters", post({ question: "Do I file?" }));
    expect(created.status).toBe(202);
    const shown = await api.request("/api/matters/m1");
    expect(await shown.json()).toMatchObject({ matter: { question: "Do I file?" }, snapshots: [] });
  });

  it("rejects an empty question, another site's form and unknown matters", async () => {
    const api = app();
    expect((await api.request("/api/matters", post({ question: " " }))).status).toBe(400);
    const form = { method: "POST", body: JSON.stringify({ question: "x" }) };
    expect((await api.request("/api/matters", form)).status).toBe(415);
    expect((await api.request("/api/matters/nope")).status).toBe(404);
  });
});
