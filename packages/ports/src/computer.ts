/** The agent's own machine. Its shell and files are reached through the session host. */
export interface AgentComputer {
  start(): Promise<void>;
  /** Removes the machine and everything saved on it. */
  reset(): Promise<void>;
  stop(): Promise<void>;
}
