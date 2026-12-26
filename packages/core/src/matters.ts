import type { Matter } from "@lecit/domain";
import type { Records } from "@lecit/ports";

export async function updateMatter(records: Records, id: string, change: Partial<Matter>) {
  const matter = await records.matter(id);
  if (!matter) throw new Error(`No matter ${id}`);
  const { note, ...rest } = matter;
  const next = { ...rest, ...change };
  await records.saveMatter(next);
  return next;
}
