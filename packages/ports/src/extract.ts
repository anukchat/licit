import type { Draft, Piece } from "@lecit/domain";

export interface Extractor {
  /** Classifies a passage and lists its facts; `focus` names sentences to look at again. */
  extract(piece: Piece & { focus?: string[] }): Promise<Draft>;
}
