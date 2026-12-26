export interface SupportChecker {
  /** Whether the quoted passages, on their own, support the statement. */
  supports(statement: string, quotes: string[]): Promise<boolean>;
  /** Whether a later law changes the rule the statement relies on. */
  replaces(statement: string, amendment: string): Promise<boolean>;
}
