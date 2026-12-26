import { z } from "zod";

export const Layer = z.enum(["statute", "regulation", "guidance", "court"]);
export type Layer = z.infer<typeof Layer>;

export const Block = z.object({ id: z.string(), text: z.string(), page: z.number().optional() });
export type Block = z.infer<typeof Block>;

export const Source = z.object({
  id: z.string(),
  title: z.string(),
  url: z.url(),
  /** The page a person reads, when it differs from the one fetched. */
  webUrl: z.url().optional(),
  layer: Layer,
});
export type Source = z.infer<typeof Source>;

/** One saved version of a source; block ids are only valid within it. */
export const Snapshot = Source.omit({ id: true }).extend({
  id: z.string(),
  sourceId: z.string(),
  fetchedAt: z.iso.datetime(),
  hash: z.string(),
  blocks: z.array(Block),
});
export type Snapshot = z.infer<typeof Snapshot>;
