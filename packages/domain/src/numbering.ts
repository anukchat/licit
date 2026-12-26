import type { Part } from "./document.ts";

export type NumberingProblem = { id: string; problem: "skipped" | "out of order" };

type Style = "letter" | "number" | "numeral" | "capital";
type Level = { style: Style; value: number; label: string; part: Part };

// The order in which US regulations open new levels.
const DEPTHS: Style[] = ["letter", "number", "numeral", "capital", "number", "numeral"];

const NUMERALS: [string, number][] = [
  ["x", 10],
  ["ix", 9],
  ["v", 5],
  ["iv", 4],
  ["i", 1],
];

function numeral(token: string): number {
  let rest = token;
  let total = 0;
  for (const [symbol, value] of NUMERALS) {
    while (rest.startsWith(symbol)) {
      total += value;
      rest = rest.slice(symbol.length);
    }
  }
  return rest ? 0 : total;
}

/** Every way a token such as "i" can be read: the ninth letter or the first numeral. */
function readings(token: string): { style: Style; value: number }[] {
  if (/^\d+$/.test(token)) return [{ style: "number", value: Number(token) }];
  // "aa" follows "z".
  const letters = /^([a-z])\1*$|^([A-Z])\2*$/.exec(token);
  const found: { style: Style; value: number }[] = [];
  if (letters) {
    const first = token.charCodeAt(0);
    const lower = first >= 97;
    const value = first - (lower ? 96 : 64) + 26 * (token.length - 1);
    found.push({ style: lower ? "letter" : "capital", value });
  }
  if (numeral(token)) found.push({ style: "numeral", value: numeral(token) });
  return found;
}

const OPENING = /^\((\w{1,6})\)(\s*(?:[-–]|through)\s*\((\w{1,6})\))?\s*/;
// A short heading, then either a dash before any number or a full stop before a first number.
const AFTER_HEADING = /^[^()]{0,200}?—\s*(?=\(\w{1,6}\))|^[^().]{0,100}\.\s+(?=\((?:1|i)\))/;

type Marker = { token: string; range: string; through: string; text: string };

/** Splits a paragraph into the levels it opens, each with the text that goes with it. */
function markers(text: string): Marker[] {
  const found: Marker[] = [];
  let rest = text;
  for (let match = OPENING.exec(rest); match; match = OPENING.exec(rest)) {
    const [opening, token = "", range = "", through = token] = match;
    rest = rest.slice(opening.length);
    const heading = OPENING.test(rest) ? "" : (AFTER_HEADING.exec(rest)?.[0] ?? "");
    rest = rest.slice(heading.length);
    const more = OPENING.test(rest);
    found.push({ token, range, through, text: (more ? heading : heading + rest).trim() });
    if (!more) break;
  }
  return found;
}

type Place = { depth: number; style: Style; value: number; problem?: NumberingProblem["problem"] };

/** Where a token fits under the open levels, best fit first. */
function places(token: string, open: Level[]): Place[] {
  const next: Place[] = [];
  const child: Place[] = [];
  const skipped: Place[] = [];
  const repeated: Place[] = [];
  const restarted: Place[] = [];
  for (const { style, value } of readings(token)) {
    let deepest = true;
    for (let depth = open.length - 1; depth >= 0; depth--) {
      const level = open[depth] as Level;
      if (level.style !== style) continue;
      if (value === level.value + 1) next.push({ depth, style, value });
      else if (deepest && value > level.value)
        skipped.push({ depth, style, value, problem: "skipped" });
      else if (deepest) repeated.push({ depth, style, value, problem: "out of order" });
      deepest = false;
    }
    if (value !== 1) continue;
    const place = { depth: open.length, style, value };
    if (DEPTHS[open.length] === style) child.push(place);
    else if (open.length) restarted.push(place);
  }
  const found = [...child, ...next, ...restarted, ...skipped, ...repeated];
  if (found.length) return found;
  // A number with no level of its own yet opens one, and is reported.
  return readings(token)
    .slice(0, 1)
    .map((reading) => ({ depth: open.length, ...reading, problem: "skipped" }));
}

/** Chooses between readings by which of them the following number can continue from. */
function choose(found: Place[], following: string | undefined, open: Level[], token: string) {
  if (found.length < 2 || !following) return found[0];
  const fits = found.find((place) => {
    const after = [...open.slice(0, place.depth), { ...place, label: token, part: open[0]?.part }];
    return places(following, after as Level[]).some((next) => !next.problem);
  });
  return fits ?? found[0];
}

// Parts that sit between numbered paragraphs and may carry the numbering on inside them.
const HOLDS_NUMBERS = new Set(["example", "extract"]);
// Lead-in words that can stand before a number.
const LEAD = /^Examples?\s*\d*\.\s*(?:[^()]{0,120}?[.—]\s*)?(?=\((?:i|1)\))/;

type Scan = { open: Level[]; problems: NumberingProblem[]; id: string };

const firstText = (item: string | Part) =>
  typeof item !== "string" && item.kind === "paragraph" && typeof item.body[0] === "string"
    ? item.body[0]
    : "";

function markersOf(item: string | Part) {
  const text = firstText(item);
  const lead = LEAD.exec(text)?.[0] ?? "";
  const found = markers(text.slice(lead.length));
  return readings(found[0]?.token ?? "").length ? { lead: lead.trim(), found } : undefined;
}

/** The numbers in reading order, so a doubtful one can look at what follows it. */
function tokens(items: (string | Part)[]): string[] {
  return items.flatMap((item) => {
    if (typeof item === "string") return [];
    if (HOLDS_NUMBERS.has(item.kind)) return tokens(item.body);
    return markersOf(item)?.found.map((marker) => marker.token) ?? [];
  });
}

/**
 * Nests one list of siblings. Levels below `floor` were opened outside this list: they still
 * count for numbering, but nothing from this list is filed under them.
 */
function nestItems(items: (string | Part)[], scan: Scan, following: () => string | undefined) {
  const body: (string | Part)[] = [];
  let floor = scan.open.length;
  const current = () =>
    (scan.open.length > floor ? scan.open.at(-1)?.part.body : undefined) ?? body;
  for (const item of items) {
    if (typeof item !== "string" && HOLDS_NUMBERS.has(item.kind)) {
      current().push({ ...item, body: nestItems(item.body, scan, following) });
      continue;
    }
    const read = markersOf(item);
    if (!read) {
      // A closing citation belongs to the whole section, not to its last paragraph.
      // What follows it must stay after it, so no level stays open.
      if (typeof item !== "string" && item.kind === "cita") {
        scan.open.length = 0;
        floor = 0;
      }
      current().push(item);
      continue;
    }
    const paragraph = item as Part;
    if (read.lead) current().push(read.lead);
    for (const marker of read.found) {
      const open = scan.open;
      const place = choose(places(marker.token, open), following(), open, marker.token);
      const label = `(${marker.token})`;
      if (place) open.length = place.depth;
      floor = Math.min(floor, open.length);
      const id = `${scan.id}${open.map((level) => level.label).join("")}${label}`;
      const part: Part = { kind: "paragraph", id, label, body: marker.text ? [marker.text] : [] };
      // A reserved range keeps its end in the text, and the next number follows from there.
      if (marker.range) part.body.unshift(marker.range.trim());
      if (place?.problem) scan.problems.push({ id, problem: place.problem });
      current().push(part);
      if (place) {
        const end = readings(marker.through).find((r) => r.style === place.style)?.value;
        open.push({ style: place.style, value: end ?? place.value, label, part });
      }
    }
    current().push(...paragraph.body.slice(1));
  }
  return body;
}

function nestOne(container: Part, problems: NumberingProblem[]): Part {
  const numbered = tokens(container.body);
  if (!numbered.length) {
    const body = container.body.map((item) =>
      typeof item === "string" ? item : nestOne(item, problems),
    );
    return { ...container, body };
  }
  let position = 0;
  const following = () => numbered[++position];
  const scan: Scan = { open: [], problems, id: container.id ?? "" };
  return { ...container, body: nestItems(container.body, scan, following) };
}

/** Builds the levels of a document that shows them only through numbers such as "(a)(1)". */
export function nestNumbered(tree: Part) {
  const problems: NumberingProblem[] = [];
  return { tree: nestOne(tree, problems), problems };
}
