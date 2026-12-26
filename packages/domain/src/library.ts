import { z } from "zod";
import { type CiteContext, citations, SECTION } from "./citations.ts";
import { risks } from "./coverage.ts";
import { type Part, textOf } from "./document.ts";
import { leadsInto } from "./pieces.ts";

/** One provision as the library keeps it: found by words or tags, followed by what it cites. */
export const Passage = z.object({
  id: z.string(),
  doc: z.string(),
  path: z.array(z.string()),
  text: z.string(),
  tags: z.array(z.string()),
  cites: z.array(z.string()),
  /** For an amendment, the words saying from when it applies. */
  applies: z.string().optional(),
});
export type Passage = z.infer<typeof Passage>;

const DEFINITION = /\bterm\s+[“"‘'][^”"’']+[”"’']\s+(?:means|includes)\b/i;
const AMENDS = /\b(?:is|are) (?:further )?(?:amended|repealed)\b/i;
const APPLIES =
  /amendments? made by this (?:section|subsection) (shall (?:apply|take effect)[^.]*(?:\.\d[^.]*)*\.)/i;
const REGULATION = new RegExp(String.raw`^(?:§\s*)?(${SECTION})((?:\([^)]*\))*)$`);

// Codes a law may name once and then cite by section number alone.
const CODES: [name: RegExp, address: string][] = [[/Internal Revenue Code of 1986/, "/us/usc/t26"]];
const DECLARES =
  /in this (title|subtitle|Act|chapter|section)\b.{0,200}reference shall be considered to be made to a section or other provision of (the [^.]+)/s;

/** The code that bare section numbers mean in this part, if something inside it says so. */
function declared(part: Part): string | undefined {
  const [, scope, code = ""] = DECLARES.exec(textOf(part)) ?? [];
  if (scope?.toLowerCase() !== part.kind.toLowerCase()) return undefined;
  return CODES.find(([name]) => name.test(code))?.[1];
}

function address(id: string, parent: string, context: CiteContext): string {
  if (id.startsWith("/")) return id;
  const [, section, below = ""] = (context.title && REGULATION.exec(id)) || [];
  if (section) {
    const levels = [...below.matchAll(/\(([^)]*)\)/g)].map((m) => `/${m[1]}`).join("");
    return `/us/cfr/t${context.title}/s${section}${levels}`;
  }
  return parent.includes("#") ? `${parent}/${id}` : `${parent.split("/")[0] || parent}#${id}`;
}

export type Reading = { doc: string; proposed?: boolean } & CiteContext;

export function passages(tree: Part, options: Reading): Passage[] {
  const found = new Map<string, Passage>();

  const scoped = /reference shall be considered to be made to/.test(textOf(tree));

  // Headed parts of a page with no ids of its own are addressed by their headings.
  const taken = new Map<string, number>();
  const named = (heading: string, parent: string) => {
    const slug = heading
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60);
    const id = parent.includes("#") ? `${parent}/${slug}` : `${parent}#${slug}`;
    const times = (taken.get(id) ?? 0) + 1;
    taken.set(id, times);
    return times > 1 ? `${id}-${times}` : id;
  };

  const visit = (
    part: Part,
    parent: string,
    above: string[],
    section = options.section,
    from?: string,
  ) => {
    const applies = (part.kind === "section" && APPLIES.exec(textOf(part))?.[1]) || from;
    const means = (scoped && declared(part)) || section;
    const headed = part.heading && !parent.startsWith("/");
    const id = part.id
      ? address(part.id, parent, options)
      : headed
        ? named(part.heading ?? "", parent)
        : parent;
    const title = [part.label, part.heading].filter(Boolean).join(" ");
    const path = title ? [...above, title] : above;
    const text = part.body.filter((item) => typeof item === "string").join("\n");
    if (text || part.cites?.length) {
      let passage = found.get(id);
      if (!passage) {
        passage = { id, doc: options.doc, path, text: "", tags: [], cites: [] };
        found.set(id, passage);
      }
      passage.text = [passage.text, text].filter(Boolean).join("\n");
      if (applies && AMENDS.test(passage.text)) passage.applies = applies;
      passage.cites.push(...(part.cites ?? []));
      passage.cites.push(...citations(text, { ...options, ...(means && { section: means }) }));
    }
    let lead = "";
    let children = false;
    for (const item of part.body) {
      if (typeof item === "string") {
        if (!children) lead = `${lead} ${item}`.trim();
        continue;
      }
      children = true;
      const leadIn = leadsInto(lead);
      visit(item, id, leadIn ? [...path, leadIn] : path, means, applies);
    }
  };
  visit(tree, options.doc, []);

  return [...found.values()].map((passage) => {
    const tags: string[] = risks(passage.text);
    if (DEFINITION.test(passage.text)) tags.push("definition");
    if (AMENDS.test(passage.text)) tags.push("amends");
    if (options.proposed) tags.push("proposed");
    const cites = new Set(passage.cites);
    cites.delete(passage.id);
    return { ...passage, tags, cites: [...cites] };
  });
}
