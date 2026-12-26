/** A model that judges rather than writes: how likely the answer to each question is yes. */
export type Decider = {
  yes(input: string, questions: Record<string, string>): Promise<Record<string, number>>;
};
