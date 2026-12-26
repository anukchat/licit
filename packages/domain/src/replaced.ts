export type Amendment = { text: string; applies?: string };

export type Replaced = { old: string; new: string; after: number; wording: string };

const STRUCK =
  /strik\w+\s+[`"“']{1,2}(\$\d[\d,]*\d|\$\d)[^$]*?insert\w+\s+[`"“']{1,2}(\$\d[\d,]*\d|\$\d)/g;
const AFTER = /after December 31, ((?:19|20)\d{2})/;
const AMOUNT = /\$\d[\d,]*\d|\$\d/g;
const YEAR = /\b(?:19|20)\d{2}\b/g;

export const amounts = (text: string) => [...new Set(text.match(AMOUNT) ?? [])];

/** Changes that may make a statement outdated; whether they govern it is for a reader to judge. */
export function replacedFigures(claim: string, amendments: Amendment[], asked = ""): Replaced[] {
  const stated = amounts(claim);
  const years = (claim.match(YEAR) ?? asked.match(YEAR) ?? []).map(Number);
  return amendments.flatMap(({ text, applies }) => {
    const after = Number(AFTER.exec(applies ?? "")?.[1]);
    if (!years.some((year) => year > after)) return [];
    return [...text.matchAll(STRUCK)].flatMap(([, old = "", next = ""]) =>
      stated.includes(old) && !stated.includes(next)
        ? [{ old, new: next, after, wording: text }]
        : [],
    );
  });
}
