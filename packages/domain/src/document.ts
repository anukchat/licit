/** One node of a document, the same shape whatever file it came from. */
export type Part = {
  kind: string;
  id?: string;
  label?: string;
  heading?: string;
  /** Addresses this part points to, as its publisher marked them. */
  cites?: string[];
  body: (string | Part)[];
};

export function textOf({ label, heading, body }: Part): string {
  const items = body.map((item) => (typeof item === "string" ? item : textOf(item)));
  return [label, heading, ...items].filter(Boolean).join(" ");
}

const squash = (text: string) => text.replace(/\s+/g, "");

/** Where a tree stops matching its source text, ignoring spacing; undefined when nothing differs. */
export function lostText(tree: Part, source: string) {
  const [kept, given] = [squash(textOf(tree)), squash(source)];
  if (kept === given) return;
  let at = 0;
  while (kept[at] === given[at]) at++;
  return { at, source: given.slice(at, at + 80), tree: kept.slice(at, at + 80) };
}
