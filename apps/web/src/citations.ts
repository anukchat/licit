import type { Answer, Quote, Snapshot } from "@lecit/domain";

export const passageKey = (quote: Quote) => `${quote.snapshotId} ${quote.blockId}`;

/** Each cited passage with its superscript number. */
export function passages(answer: Answer): { number: number; quote: Quote }[] {
  const found = new Map<string, Quote>();
  for (const quote of answer.claims.flatMap((claim) => claim.quotes)) {
    if (!found.has(passageKey(quote))) found.set(passageKey(quote), quote);
  }
  return [...found.values()].map((quote, index) => ({ number: index + 1, quote }));
}

const EDGE = 5;
// A dash separates parts of a text fragment, so it has to be escaped as well.
const encode = (words: string[]) => encodeURIComponent(words.join(" ")).replaceAll("-", "%2D");

/** The official page, asking the browser to highlight the passage. */
export function liveLink(snapshot: Pick<Snapshot, "url" | "webUrl">, text: string): string {
  const words = text.split(/\s+/);
  const range =
    words.length > EDGE * 2
      ? `${encode(words.slice(0, EDGE))},${encode(words.slice(-EDGE))}`
      : encode(words);
  return `${snapshot.webUrl ?? snapshot.url}#:~:text=${range}`;
}

export function asText(answer: Answer, snapshots: Snapshot[]): string {
  const list = passages(answer);
  const numberOf = new Map(list.map((item) => [passageKey(item.quote), item.number]));
  const claims = answer.claims.map((claim) => {
    const marks = claim.quotes.map((quote) => `[${numberOf.get(passageKey(quote))}]`).join("");
    const doubt = claim.status === "supported" ? "" : " (unconfirmed)";
    return `${claim.text} ${marks}${doubt}`;
  });
  const sources = list.map(({ number, quote }) => {
    const snapshot = snapshots.find((item) => item.id === quote.snapshotId);
    return snapshot
      ? `[${number}] ${snapshot.title}: ${liveLink(snapshot, quote.text)}`
      : `[${number}]`;
  });
  return `${claims.join("\n")}\n\n${sources.join("\n")}`;
}
