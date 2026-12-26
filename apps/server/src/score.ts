import type { Answer } from "@lecit/domain";

export type Case = { question: string; mustState: string[]; mustCite: string[] };

/** What a hand-checked case finds wrong with an answer; empty means it passed. */
export function score({ mustState, mustCite }: Case, answer: Answer | undefined): string[] {
  if (!answer) return ["No answer."];
  const supported = answer.claims.filter((claim) => claim.status === "supported");
  const stated = supported.map((claim) => claim.text).join(" ");
  const sources = supported.flatMap((c) => c.quotes.map((q) => q.snapshotId.split("@")[0]));
  const unsupported = answer.claims.length - supported.length;
  return [
    ...mustState.filter((f) => !stated.includes(f)).map((f) => `Does not state ${f}.`),
    ...(mustCite.some((id) => sources.includes(id))
      ? []
      : [`Cites none of ${mustCite.join(", ")}.`]),
    ...(unsupported ? [`${unsupported} unsupported claim(s).`] : []),
  ];
}
