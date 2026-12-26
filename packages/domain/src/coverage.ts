export type Risk = "amount" | "date" | "citation" | "duty" | "exception";

const RISKS: [Risk, RegExp][] = [
  ["amount", /\$\s?\d|\b\d+(?:\.\d+)?\s?(?:%|percent\b)/i],
  [
    "date",
    /\b(?:19|20)\d{2}\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d/,
  ],
  ["citation", /§|\b(?:sections?|paragraphs?|U\.S\.C\.|CFR)\s+\(?\d|\bparagraphs?\s+\(/i],
  ["duty", /\b(?:shall|must|may not|is required to|are required to|prohibited)\b/i],
  [
    "exception",
    /\b(?:except|excluded?|excluding|unless|notwithstanding|provided that|other than|does not apply|shall not apply|subject to)\b/i,
  ],
];

export const risks = (text: string): Risk[] =>
  RISKS.filter(([, pattern]) => pattern.test(text)).map(([risk]) => risk);

// Full stops that end an abbreviation, not a sentence.
const ABBREVIATION =
  /(?:\b(?:U\.S|U\.S\.C|C\.F\.R|Pub|L|No|Treas|Reg|Rev|Proc|Rul|Stat|Sec|Secs|Jan|Feb|Mar|Apr|Aug|Sept|Sep|Oct|Nov|Dec|Inc|Co|Corp|v|e\.g|i\.e|T\.D|Cir|Supp|Ed|App)|\b[A-Z])\.\s*$/;

const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });

export function sentences(text: string): string[] {
  const found: string[] = [];
  let held = "";
  for (const { segment } of segmenter.segment(text)) {
    held += segment;
    if (ABBREVIATION.test(held)) continue;
    if (held.trim()) found.push(held.trim());
    held = "";
  }
  if (held.trim()) found.push(held.trim());
  return found;
}

export type Accounted = { quotes: string[]; noRule: string[] };

const plain = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

/** Whether a quote and a sentence are about the same words, leaving no risk outside the quote. */
function covers(quote: string, sentence: string) {
  if (quote.includes(sentence)) return true;
  // A few words are not evidence that the sentence was read.
  if (!sentence.includes(quote) || quote.length * 2 < sentence.length) return false;
  const inside = new Set(risks(quote));
  return risks(sentence.replace(quote, " ")).every((risk) => inside.has(risk));
}

/** Every sentence must lead to a record or be marked as stating no rule; returns those that do not. */
export function account(text: string, { quotes, noRule }: Accounted) {
  const quoted = quotes.map(plain);
  const dismissed = new Set(noRule.map(plain));
  const all = sentences(text);
  const open = all.flatMap((sentence) => {
    const key = plain(sentence);
    const found = risks(sentence);
    if (quoted.some((quote) => covers(quote, key))) return [];
    // A sentence with a risk in it cannot simply be waved away.
    if (dismissed.has(key) && !found.length) return [];
    return [{ sentence, risks: found }];
  });
  return { total: all.length, open };
}
