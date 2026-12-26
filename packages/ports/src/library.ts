import type { Passage } from "@lecit/domain";

export type Search = { tag?: string; under?: string; limit?: number };

export type Listed = Pick<Passage, "id" | "path" | "tags" | "text" | "applies">;

export type Provision = {
  /** The passage at that address, if it has words of its own. */
  passage?: Passage;
  /** What sits under it, in reading order. */
  under: Passage[];
  citedBy: Listed[];
  citedByTotal: number;
};

export type Section = { id: string; path: string[] };

export type Library = {
  /** Stores a document's passages, replacing any it held before. */
  put(doc: string, passages: Passage[]): Promise<void>;
  /** Every section of the codes held, with the headings above it and its own. */
  sections(): Promise<Section[]>;
  search(query: string, options?: Search): Promise<Passage[]>;
  /** An address takes in everything under it. */
  get(id: string): Promise<Provision>;
};
