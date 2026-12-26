import { z } from "zod";
import type { Snapshot } from "./source.ts";

export const Citation = z.object({ snapshotId: z.string(), blockIds: z.array(z.string()).min(1) });
export type Citation = z.infer<typeof Citation>;

export const Claim = z.object({ text: z.string().min(1), citations: z.array(Citation) });
export type Claim = z.infer<typeof Claim>;

export const Quote = z.object({ snapshotId: z.string(), blockId: z.string(), text: z.string() });
export type Quote = z.infer<typeof Quote>;

export const CheckedClaim = Claim.extend({
  status: z.enum(["supported", "unsupported"]),
  quotes: z.array(Quote),
  problems: z.array(z.string()),
});
export type CheckedClaim = z.infer<typeof CheckedClaim>;

const AMOUNT_OR_YEAR = /\$\d[\d,]*(?:\.\d+)?|\b(?:19|20)\d{2}\b/g;

const figures = (text: string) =>
  new Set((text.match(AMOUNT_OR_YEAR) ?? []).map((figure) => figure.replace(/,+$/, "")));

const APPLIES_AFTER = /\b(?:after December 31,|beginning after) ((?:19|20)\d{2})\b/g;

function missingFigures(claim: string, quoted: string, asked: string): string[] {
  const stated = figures(quoted);
  const users = figures(asked);
  const after = Math.min(...[...quoted.matchAll(APPLIES_AFTER)].map((match) => Number(match[1])));
  const claimed = [...figures(claim)];
  // The user's own amount is only a fact to compare when an amount from the source is beside it.
  const compares = claimed.some((figure) => figure.startsWith("$") && stated.has(figure));
  return claimed.filter((figure) => {
    if (stated.has(figure)) return false;
    if (figure.startsWith("$")) return !(compares && users.has(figure));
    return !(Number(figure) > after);
  });
}

export function verifyAnswer(claims: Claim[], snapshots: Snapshot[], asked = ""): CheckedClaim[] {
  const byId = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));
  return claims.map((claim) => {
    const quotes: Quote[] = [];
    const problems: string[] = [];
    if (claim.citations.length === 0) problems.push("No citation.");
    for (const { snapshotId, blockIds } of claim.citations) {
      for (const blockId of blockIds) {
        const block = byId.get(snapshotId)?.blocks.find((candidate) => candidate.id === blockId);
        if (block) quotes.push({ snapshotId, blockId, text: block.text });
        else problems.push("A passage it points to could not be found in the source.");
      }
    }
    if (problems.length === 0) {
      const quoted = quotes.map((quote) => quote.text).join(" ");
      for (const figure of missingFigures(claim.text, quoted, asked)) {
        problems.push(`${figure} is not in the cited text.`);
      }
    }
    return {
      ...claim,
      quotes,
      problems: [...new Set(problems)],
      status: problems.length ? "unsupported" : "supported",
    };
  });
}
