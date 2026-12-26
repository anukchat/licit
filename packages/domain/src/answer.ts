import { z } from "zod";
import type { Snapshot } from "./source.ts";

export const Citation = z.object({ snapshotId: z.string(), blockIds: z.array(z.string()).min(1) });
export type Citation = z.infer<typeof Citation>;

export const Claim = z.object({ text: z.string().min(1), citations: z.array(Citation) });
export type Claim = z.infer<typeof Claim>;

export type Quote = { snapshotId: string; blockId: string; text: string };

export type CheckedClaim = Claim & {
  status: "supported" | "unsupported";
  quotes: Quote[];
  problems: string[];
};

const AMOUNT_OR_YEAR = /\$\d[\d,]*(?:\.\d+)?|\b(?:19|20)\d{2}\b/g;

const figures = (text: string) =>
  new Set((text.match(AMOUNT_OR_YEAR) ?? []).map((figure) => figure.replace(/,+$/, "")));

export function verifyAnswer(claims: Claim[], snapshots: Snapshot[]): CheckedClaim[] {
  const byId = new Map(snapshots.map((snapshot) => [snapshot.id, snapshot]));
  return claims.map((claim) => {
    const quotes: Quote[] = [];
    const problems: string[] = [];
    if (claim.citations.length === 0) problems.push("No citation.");
    for (const { snapshotId, blockIds } of claim.citations) {
      for (const blockId of blockIds) {
        const block = byId.get(snapshotId)?.blocks.find((candidate) => candidate.id === blockId);
        if (block) quotes.push({ snapshotId, blockId, text: block.text });
        else problems.push(`Block ${blockId} is not in ${snapshotId}.`);
      }
    }
    if (problems.length === 0) {
      const quoted = figures(quotes.map((quote) => quote.text).join(" "));
      for (const figure of figures(claim.text)) {
        if (!quoted.has(figure)) problems.push(`${figure} is not in the cited text.`);
      }
    }
    return { ...claim, quotes, problems, status: problems.length ? "unsupported" : "supported" };
  });
}
