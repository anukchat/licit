import { z } from "zod";
import { CheckedClaim } from "./answer.ts";

export const Matter = z.object({
  id: z.string(),
  question: z.string().min(1),
  status: z.enum(["researching", "needs_input", "answered", "failed", "outdated"]),
  note: z.string().optional(),
  createdAt: z.iso.datetime(),
});
export type Matter = z.infer<typeof Matter>;

export const Answer = z.object({
  matterId: z.string(),
  claims: z.array(CheckedClaim),
  createdAt: z.iso.datetime(),
});
export type Answer = z.infer<typeof Answer>;

/** What a step found, in a form a screen can draw. */
export const StepView = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("matches"),
    items: z.array(
      z.object({ address: z.string(), heading: z.string(), tags: z.array(z.string()) }),
    ),
  }),
  z.object({
    kind: z.literal("provision"),
    address: z.string(),
    heading: z.string(),
    excerpt: z.string(),
    cites: z.array(z.string()),
    changedBy: z.array(
      z.object({ address: z.string(), heading: z.string(), applies: z.string().optional() }),
    ),
  }),
]);
export type StepView = z.infer<typeof StepView>;

/** One thing said or done in a matter, in the order it happened. */
export const Entry = z.discriminatedUnion("type", [
  z.object({ type: z.enum(["user", "recheck"]), id: z.string(), text: z.string() }),
  z.object({ type: z.literal("tool"), id: z.string(), name: z.string(), args: z.unknown() }),
  z.object({ type: z.literal("result"), id: z.string(), call: z.string(), view: StepView }),
]);
export type Entry = z.infer<typeof Entry>;

/** The session map: which harness holds each agent conversation under a matter. */
export const SessionRecord = z.object({
  id: z.string(),
  matterId: z.string(),
  agent: z.string(),
  harness: z.string(),
  /** The turn in flight, kept so a restart can send it again. */
  input: z.string(),
  requestId: z.string(),
  done: z.boolean(),
});
export type SessionRecord = z.infer<typeof SessionRecord>;
