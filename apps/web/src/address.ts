const FORMS: [RegExp, (title: string, section: string) => string][] = [
  [/^\/us\/usc\/t(\w+)\/s([^/]+)/, (title, section) => `${title} U.S.C. § ${section}`],
  [/^\/us\/cfr\/t(\w+)\/s([^/]+)/, (title, section) => `${title} CFR § ${section}`],
  [/^\/us\/pl\/(\d+)\/(\d+)/, (congress, law) => `Pub. L. ${congress}-${law}`],
];

const levels = (rest: string) => rest.split("/").filter(Boolean);

export function addressLabel(address: string): string {
  for (const [pattern, label] of FORMS) {
    const match = pattern.exec(address);
    if (!match) continue;
    const [all, first = "", second = ""] = match;
    const below = levels(address.slice(all.length));
    // A public law's first level is its section; everything below is a paragraph.
    const section = address.startsWith("/us/pl/") ? below.shift()?.replace(/^s/, "") : undefined;
    const paragraphs = below.map((part) => `(${part})`).join("");
    return `${label(first, second)}${section ? ` § ${section}` : ""}${paragraphs}`;
  }
  return address;
}

const ADDRESSED = /^\/us\/(?:usc|cfr|pl)\/[^/]+\/[^/]+((?:\/[^/:]+)*):\s*/;

/** A saved library paragraph is its address, then its words. */
export function paragraph(text: string) {
  const match = ADDRESSED.exec(text);
  const below = levels(match?.[1] ?? "");
  const last = below.at(-1);
  return {
    mark: last ? `(${last})` : "",
    depth: below.length,
    words: match ? text.slice(match[0].length) : text,
  };
}

export const quoteWords = (text: string) => paragraph(text).words;
