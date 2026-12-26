import type { Part } from "./document.ts";

/** One passage to read, with what a reader needs to understand it on its own. */
export type Piece = { id: string; context: string[]; text: string };

export const leadsInto = (words: string) => (/[—:]\s*(?:and|or)?$/.test(words) ? words : "");

export function pieces(part: Part, id = "", context: string[] = []): Piece[] {
  const own = part.id ?? id;
  const title = [part.label, part.heading].filter(Boolean).join(" ");
  const found: Piece[] = [];
  // Words before the first child lead into it and into its siblings.
  let lead = "";
  let children = false;
  for (const item of part.body) {
    if (typeof item === "string") {
      found.push({
        id: own,
        context: title && part.heading ? [...context, title] : context,
        text: item,
      });
      if (!children) lead = `${lead} ${item}`.trim();
      continue;
    }
    children = true;
    // Only words ending in a dash or colon are finished by what follows; others are not repeated.
    const leadIn = leadsInto(lead);
    const above = [part.label, part.heading, leadIn].filter(Boolean).join(" ");
    // One by one: a whole code has more passages than a call can take as arguments.
    for (const piece of pieces(item, own, above ? [...context, above] : context)) found.push(piece);
  }
  return found;
}

/** Whether a passage is the asked for one or sits under it. */
export function within(id: string, wanted: string): boolean {
  return id === wanted || (id.startsWith(wanted) && /^[/(]/.test(id.slice(wanted.length)));
}
