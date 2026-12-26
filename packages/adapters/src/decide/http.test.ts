import { describe, expect, it } from "vitest";
import { jevDecider } from "./http.ts";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("jevDecider", () => {
  it("asks yes or no questions and returns each probability", async () => {
    let sent: { url: string; init: RequestInit } | undefined;
    const decider = jevDecider({
      apiKey: "k",
      fetch: async (url, init) => {
        sent = { url: String(url), init: init ?? {} };
        return reply({ answers: { a: { type: "noul", noul: 0.2 } } });
      },
    });
    expect(await decider.yes("Passage", { a: "Is it a rule?" })).toEqual({ a: 0.2 });
    expect(sent?.url).toBe("https://api.typesafe.ai/v1/systemone");
    expect(sent?.init.headers).toMatchObject({ authorization: "Bearer k" });
    expect(JSON.parse(String(sent?.init.body))).toEqual({
      model: "jev-latest",
      state: "Passage",
      questions: { a: { type: "noul", instructions: "Is it a rule?" } },
    });
  });

  it("waits as long as it is told to when the quota is used up, if it may", async () => {
    const waits: number[] = [];
    const replies = [
      reply({ error: { message: "Please retry in 27s." } }, 429),
      reply({ answers: { a: { noul: 0.4 } } }),
    ];
    const decider = jevDecider({
      apiKey: "k",
      retries: 1,
      wait: async (ms) => void waits.push(ms),
      fetch: async () => replies.shift() as Response,
    });
    expect(await decider.yes("x", { a: "?" })).toEqual({ a: 0.4 });
    expect(waits).toEqual([28_000]);
  });

  it.each([
    ["refuses", reply({ error: { message: "quota" } }, 429), "429"],
    ["leaves a question out", reply({ answers: {} }), "no answer"],
  ])("fails when the service %s", async (_, response, message) => {
    const decider = jevDecider({ apiKey: "k", fetch: async () => response });
    await expect(decider.yes("x", { a: "?" })).rejects.toThrow(message);
  });
});
