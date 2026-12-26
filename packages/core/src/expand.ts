import { interleave } from "@lecit/domain";
import type { Library, Rewriter } from "@lecit/ports";

/** Searches the question as asked and in the law's likely words, taking from each in turn. */
export function expanded<T extends Library>(
  library: T,
  rewriter: Rewriter,
  onError: (error: unknown) => void = console.error,
): T {
  const asked = new Map<string, Promise<string>>();
  function terms(query: string) {
    const known = asked.get(query);
    if (known) return known;
    const made = rewriter.terms(query).catch((error) => {
      // A failure is not remembered, so the next search tries again.
      asked.delete(query);
      onError(error);
      return "";
    });
    asked.set(query, made);
    return made;
  }
  return {
    ...library,
    async search(query, options = {}) {
      const { limit = 10 } = options;
      const added = await terms(query);
      const found = await Promise.all(
        [query, added].filter(Boolean).map((words) => library.search(words, options)),
      );
      return interleave(found, (item) => `${item.doc} ${item.id}`).slice(0, limit);
    },
  };
}
