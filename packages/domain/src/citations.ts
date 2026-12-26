/** What bare numbers mean in the collection being read; without it they are left alone. */
export type CiteContext = { title?: string; section?: string };

const LEVELS = String.raw`((?:\([0-9A-Za-z]{1,4}\))*)`;
/** A regulation section number, which may hold brackets: 301.6103(h)(2)-1. */
export const SECTION = String.raw`\d+\.\d+[A-Za-z]?(?:(?:\([0-9A-Za-z]+\))*-\d+[A-Z]*)?`;
const CFR = new RegExp(String.raw`§§?\s*(${SECTION})${LEVELS}`, "g");
const USC = new RegExp(
  String.raw`(?:\b(\d+)\s+U\.S\.C\.\s+|\b[Ss]ections?\s+)(\d+[A-Z]{0,2}(?![.\d]))${LEVELS}(?!\s+of\s+(?:the|such|Public)\b)`,
  "g",
);
const LAW = /\b(?:Public Law|Pub\. L\.)\s+(\d+)[-–](\d+)/g;

const levels = (found = "") => [...found.matchAll(/\(([^)]+)\)/g)].map((m) => `/${m[1]}`).join("");

export function citations(text: string, context: CiteContext): string[] {
  const found: string[] = [];
  if (context.title) {
    for (const [, section, below] of text.matchAll(CFR))
      found.push(`/us/cfr/t${context.title}/s${section}${levels(below)}`);
  }
  for (const [, title, section, below] of text.matchAll(USC)) {
    const base = title ? `/us/usc/t${title}` : context.section;
    if (base) found.push(`${base}/s${section}${levels(below)}`);
  }
  for (const [, congress, law] of text.matchAll(LAW)) found.push(`/us/pl/${congress}/${law}`);
  return [...new Set(found)];
}
