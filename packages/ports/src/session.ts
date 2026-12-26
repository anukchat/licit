import type { z } from "zod";

/** The signal aborts when the host shuts down or the turn is stopped. */
export type ToolContext = { sessionId: string; signal: AbortSignal };

export type Tool<Args = unknown> = {
  name: string;
  description: string;
  parameters: z.ZodType<Args>;
  /** True when running it again after a crash is harmless. */
  repeatable: boolean;
  execute(args: Args, context: ToolContext): Promise<{ output: string; endTurn?: boolean }>;
};

export const defineTool = <Args>(tool: Tool<Args>): Tool => tool as Tool;

export type Agent = {
  instructions: string;
  tools: Tool[];
  /** Also give the agent a shell and files on the host's computer, if it has one. */
  computer?: boolean;
};

export type Turn = { sessionId: string; agent: string; input: string; requestId: string };

export type Outcome = { status: "done"; text: string } | { status: "failed"; reason: string };

export type Progress = { type: "tool"; name: string; args: unknown };

export interface SessionHost {
  readonly harness: string;
  /** Sending the same requestId again resumes or returns that turn instead of repeating it. */
  send(turn: Turn, onProgress?: (progress: Progress) => void): Promise<Outcome>;
  close(): Promise<void>;
}
