export type Rewriter = {
  /** The words the law itself would likely use for what a question is about. */
  terms(question: string): Promise<string>;
};
