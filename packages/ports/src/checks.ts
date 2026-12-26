export interface SupportChecker {
  /** Whether the quoted passages, on their own, support the statement. */
  supports(statement: string, quotes: string[]): Promise<boolean>;
}
