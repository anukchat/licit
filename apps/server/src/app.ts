import type { Research } from "@lecit/core";
import type { Records } from "@lecit/ports";
import { Hono, type MiddlewareHandler } from "hono";
import { z } from "zod";

export type AppOptions = {
  records: Records;
  research: Research;
  /** The tool each matter's agent ran last. */
  steps: Map<string, string>;
  checkNow(): Promise<void>;
};

const Question = z.object({ question: z.string().trim().min(1).max(4000) });
const Reply = z.object({ text: z.string().trim().min(1).max(4000) });

// Browsers cannot send JSON to another origin without asking first, which blocks forged posts.
const jsonOnly: MiddlewareHandler = async (c, next) => {
  if (c.req.method === "POST" && !c.req.header("content-type")?.startsWith("application/json")) {
    return c.json({ error: "Send JSON." }, 415);
  }
  await next();
};

const body = async (request: Request) => request.json().catch(() => undefined);

export function createApp({ records, research, steps, checkNow }: AppOptions) {
  return new Hono()
    .use("/api/*", jsonOnly)
    .get("/api/matters", async (c) => c.json(await records.matters()))
    .post("/api/watch", async (c) => {
      await checkNow();
      return c.json({}, 202);
    })
    .post("/api/matters", async (c) => {
      const input = Question.safeParse(await body(c.req.raw));
      if (!input.success) return c.json({ error: "Write a question." }, 400);
      const { matter } = await research.ask(input.data.question);
      return c.json(matter, 202);
    })
    .post("/api/matters/:id/reply", async (c) => {
      const input = Reply.safeParse(await body(c.req.raw));
      if (!input.success) return c.json({ error: "Write a reply." }, 400);
      const matter = await records.matter(c.req.param("id"));
      if (!matter) return c.json({ error: "Not found." }, 404);
      if (matter.status === "researching") return c.json({ error: "Still researching." }, 409);
      return c.json((await research.reply(matter.id, input.data.text)).matter, 202);
    })
    .get("/api/matters/:id", async (c) => {
      const matter = await records.matter(c.req.param("id"));
      if (!matter) return c.json({ error: "Not found." }, 404);
      const answer = await records.answer(matter.id);
      const cited = new Set(answer?.claims.flatMap((x) => x.quotes.map((q) => q.snapshotId)));
      const found = await Promise.all([...cited].map((id) => records.snapshot(id)));
      const snapshots = found.filter((snapshot) => snapshot !== undefined);
      return c.json({ matter, answer, snapshots, step: steps.get(matter.id) });
    });
}
