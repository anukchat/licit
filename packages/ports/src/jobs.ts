export interface Scheduler {
  /** Runs the job on a cron schedule; only one run of a name at a time. */
  every(name: string, cron: string, run: () => Promise<void>): Promise<void>;
  /** Queues one run now. */
  trigger(name: string): Promise<void>;
  close(): Promise<void>;
}
