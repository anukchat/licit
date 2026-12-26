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

/** One thing said or done in a matter, in the order it happened. */
export const Entry = z.discriminatedUnion("type", [
  z.object({ type: z.enum(["user", "recheck"]), id: z.string(), text: z.string() }),
  z.object({ type: z.literal("tool"), id: z.string(), name: z.string(), args: z.unknown() }),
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
