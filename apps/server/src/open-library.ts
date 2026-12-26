import { llmRewriter, localEmbedder, openPostgresLibrary } from "@lecit/adapters";
import { expanded } from "@lecit/core";
import { config } from "./config.ts";
import { modelsFor } from "./models.ts";

/** The library as configured. */
export async function openLibrary() {
  const library = await openPostgresLibrary(config.DATABASE_URL, {
    ...(config.LECIT_MEANING && { embedder: localEmbedder(config.LECIT_EMBED_MODEL) }),
  });
  if (!config.LECIT_EXPAND) return library;
  return expanded(library, llmRewriter(modelsFor(config.LECIT_MODEL), config.LECIT_MODEL));
}
