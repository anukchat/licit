import { account, checkQuotes, type Draft, type Piece } from "@lecit/domain";
import type { Extractor } from "@lecit/ports";

/** Reads a passage, then looks once more at any risky sentence that nothing accounts for. */
export async function extractPiece(extractor: Extractor, piece: Piece) {
  const drafts: Draft[] = [await extractor.extract(piece)];
  const review = () => {
    const checked = drafts.map((draft) => checkQuotes(draft, piece.text));
    const facts = checked.flatMap((result) => result.facts);
    const { open } = account(piece.text, {
      quotes: facts.map((fact) => fact.quote),
      noRule: drafts.flatMap((draft) => draft.noRule.map((item) => item.sentence)),
    });
    return { facts, dropped: checked.flatMap((result) => result.dropped), open };
  };
  const focus = review()
    .open.filter((item) => item.risks.length)
    .map((item) => item.sentence);
  if (focus.length) drafts.push(await extractor.extract({ ...piece, focus }));
  return { kind: drafts[0]?.kind, ...review() };
}
