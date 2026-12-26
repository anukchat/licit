import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Library } from "@lecit/ports";

// qmd (github.com/tobi/qmd, MIT) is on trial, so it is installed beside the repo, not in it.
export type Qmd = {
  search(options: {
    query: string;
    limit: number;
    candidateLimit: number;
    rerank: boolean;
  }): Promise<{ file: string; bestChunk: string }[]>;
};

export type Text = { id: string; doc: string; title: string; text: string };
export type Name = Pick<Text, "id" | "doc" | "title">;

/** One Markdown file for each section; returns which section each file number is. */
export async function writeSections(sections: Text[], dir: string): Promise<Name[]> {
  await mkdir(dir, { recursive: true });
  for (const [i, { title, text }] of sections.entries()) {
    await writeFile(join(dir, `s${i}.md`), `# ${title}\n\n${text}\n`);
  }
  return sections.map(({ id, doc, title }) => ({ id, doc, title }));
}

export function qmdLibrary<T extends Library>(
  library: T,
  store: Qmd,
  names: Name[],
  { rerank }: { rerank: boolean },
): T {
  return {
    ...library,
    async search(query, options = {}) {
      // qmd knows nothing of tags or addresses.
      if (options.tag || options.under) return library.search(query, options);
      const { limit = 10 } = options;
      const candidateLimit = Math.max(limit, 40);
      const found = await store.search({ query, limit, candidateLimit, rerank });
      return found.flatMap(({ file, bestChunk }) => {
        const name = names[Number(/s(\d+)\.md$/.exec(file)?.[1])];
        if (!name) return [];
        const { id, doc, title } = name;
        return [{ id, doc, path: title.split(" > "), text: bestChunk, tags: [], cites: [] }];
      });
    },
  };
}

export async function loadQmd(dir: string) {
  const entry = resolve(dir, "node_modules/@tobilu/qmd/dist/index.js");
  const { createStore } = await import(pathToFileURL(entry).href);
  return createStore({
    dbPath: resolve(dir, "index.sqlite"),
    config: { collections: { law: { path: resolve(dir, "docs"), pattern: "**/*.md" } } },
  });
}

export async function openQmd(dir: string) {
  const names: Name[] = JSON.parse(await readFile(join(dir, "names.json"), "utf8"));
  return { store: (await loadQmd(dir)) as Qmd, names };
}
