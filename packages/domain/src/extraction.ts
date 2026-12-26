import { z } from "zod";

export const Fact = z.object({
  /** Words copied from the passage that state the fact. */
  quote: z.string().min(1),
  /** Such as who, must, threshold, deadline, exceptions, or any other key the text calls for. */
  fields: z.record(z.string(), z.string()),
});
export type Fact = z.infer<typeof Fact>;

export const Draft = z.object({
  kind: z.enum([
    "rule",
    "definition",
    "exception",
    "penalty",
    "procedure",
    "form instruction",
    "amendment",
    "commentary",
    "other",
  ]),
  facts: z.array(Fact),
  noRule: z.array(z.object({ sentence: z.string(), reason: z.string() })),
});
export type Draft = z.infer<typeof Draft>;

export type Dropped = { fact: Fact; why: string };

const plain = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

const FIGURES = /\$\s?\d[\d,]*(?:\.\d+)?|\d+(?:\.\d+)?\s?%|\b(?:19|20)\d{2}\b/g;

/** Keeps only facts whose words, and every figure they state, are really in the passage. */
export function checkQuotes({ facts }: Draft, text: string) {
  const source = plain(text);
  const kept: Fact[] = [];
  const dropped: Dropped[] = [];
  for (const fact of facts) {
    const quote = plain(fact.quote);
    const stated = Object.values(fact.fields).join(" ").match(FIGURES) ?? [];
    const missing = stated.find((figure) => !quote.includes(figure.toLowerCase()));
    if (!source.includes(quote)) dropped.push({ fact, why: "quote not in the text" });
    else if (missing) dropped.push({ fact, why: `${missing} is not in the quote` });
    else kept.push(fact);
  }
  return { facts: kept, dropped };
}
