const bare = (text: string) => text.toLowerCase().replace(/[^a-z0-9$]+/g, "");

const WINDOW = 40;

/** The first page with the most stretches of the quote on it. */
export function findPage(pages: string[], quote: string): number {
  const words = bare(quote);
  const stretches = Array.from({ length: Math.ceil(words.length / WINDOW) }, (_, index) =>
    words.slice(index * WINDOW, (index + 1) * WINDOW),
  );
  const scores = pages.map(bare).map((page) => stretches.filter((s) => page.includes(s)).length);
  return Math.max(0, scores.indexOf(Math.max(...scores))) + 1;
}

/** Whether a line of the page is part of the quote. */
export function holds(quote: string, line: string): boolean {
  const text = bare(line);
  return text.length >= 12 && bare(quote).includes(text);
}
