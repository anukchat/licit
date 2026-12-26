const bare = (text: string) => text.toLowerCase().replace(/[^a-z0-9$]+/g, "");

const WINDOW = 40;

/** The page with most of the quote, its opening words counting for more than its ending. */
export function findPage(pages: string[], quote: string): number {
  const words = bare(quote);
  const stretches = Array.from({ length: Math.ceil(words.length / WINDOW) }, (_, index) =>
    words.slice(index * WINDOW, (index + 1) * WINDOW),
  );
  const scores = pages
    .map(bare)
    .map((page) =>
      stretches.reduce((sum, s, index) => sum + (page.includes(s) ? 1 / (index + 1) : 0), 0),
    );
  return Math.max(0, scores.indexOf(Math.max(...scores))) + 1;
}

/** Whether a line of the page is part of the quote. */
export function holds(quote: string, line: string): boolean {
  const text = bare(line);
  const words = bare(quote);
  return text.length >= 12 && (words.includes(text) || text.includes(words.slice(0, 24)));
}
