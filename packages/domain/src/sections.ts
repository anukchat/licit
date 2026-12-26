/** The section an address sits in; an address without one stands for itself. */
export const sectionOf = (id: string) =>
  /^\/us\/(?:usc|cfr)\/t\d+\/s[^/]+/.exec(id)?.[0] ??
  /^\/us\/pl\/.*?\/s\d[0-9A-Z]*(?=\/|$)/.exec(id)?.[0] ??
  id;

export type Chunk = { id: string; text: string };

type Chunked = { id: string; path: string[]; text: string };

// A very long section is covered by its opening parts; the rest is still found by its words.
const MOST = 8;

/** Stretches of a section short enough to be read for meaning, each under the section's title. */
export function chunks(passages: Chunked[], size = 1500): Chunk[] {
  const found: Chunk[] = [];
  let section = "";
  let count = 0;
  let open: (Chunk & { title: string }) | undefined;
  const close = () => {
    if (open && count++ < MOST) found.push({ id: open.id, text: open.text.slice(0, size) });
    open = undefined;
  };
  for (const { id, path, text } of passages) {
    if (sectionOf(id) !== section) {
      close();
      section = sectionOf(id);
      count = 0;
    }
    if (open && open.text.length + text.length > size) close();
    if (open) open.text += `\n${text}`;
    else {
      const title = path.slice(-2).join(" > ");
      open = { id, title, text: `${title}\n${text}` };
    }
  }
  close();
  return found;
}
