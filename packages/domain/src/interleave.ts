/** Each list's next in turn, so no one way of finding crowds out another. */
export function interleave<T>(lists: T[][], key: (item: T) => string): T[] {
  const found = new Map<string, T>();
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) {
      const item = list[i];
      if (item !== undefined && !found.has(key(item))) found.set(key(item), item);
    }
  }
  return [...found.values()];
}
