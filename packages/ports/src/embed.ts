/** Turns text into a direction, so that two ways of saying one thing lie close. */
export type Embedder = {
  /** Vectors from different models are never compared. */
  name: string;
  embed(texts: string[], as: "query" | "passage"): Promise<Float32Array[]>;
};
