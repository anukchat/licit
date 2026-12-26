export interface SupportChecker {
  /** Whether the quoted passages support the statement, read as an answer to what was asked. */
  supports(statement: string, quotes: string[], asked?: string): Promise<boolean>;
  /** Whether a later law changes the rule the statement relies on. */
  replaces(statement: string, amendment: string): Promise<boolean>;
}
