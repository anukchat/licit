import type { StepView } from "@lecit/domain";
import type { z } from "zod";

/** The signal aborts when the host shuts down or the turn is stopped. */
export type ToolContext = { sessionId: string; signal: AbortSignal };

/** `view` is what a screen draws for the step; the model only reads `output`. */
export type ToolResult = { output: string; endTurn?: boolean; view?: StepView };

export type Tool<Args = unknown> = {
  name: string;
  description: string;
  parameters: z.ZodType<Args>;
  /** True when running it again after a crash is harmless. */
  repeatable: boolean;
  execute(args: Args, context: ToolContext): Promise<ToolResult>;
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

export type Progress =
  | { type: "tool"; call?: string; name: string; args: unknown }
  | { type: "result"; call: string; view: StepView };

export interface SessionHost {
  readonly harness: string;
  /** Sending the same requestId again resumes or returns that turn instead of repeating it. */
  send(turn: Turn, onProgress?: (progress: Progress) => void): Promise<Outcome>;
  close(): Promise<void>;
}
