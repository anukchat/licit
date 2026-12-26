import {
  type Database,
  llmRewriter,
  localEmbedder,
  openDatabase,
  openPostgresLibrary,
} from "@lecit/adapters";
import { expanded } from "@lecit/core";
import { config } from "./config.ts";
import { modelsFor } from "./models.ts";

/** The library as configured. */
export async function openLibrary(database?: Database) {
  const shared = database ?? (await openDatabase(config.DATABASE_URL));
  const library = await openPostgresLibrary(shared, {
    migrations: config.LECIT_MIGRATIONS,
    ...(config.LECIT_MEANING && {
      embedder: localEmbedder(config.LECIT_EMBED_MODEL, config.LECIT_MODELS),
    }),
  });
  if (!config.LECIT_EXPAND) return library;
  return expanded(library, llmRewriter(modelsFor(config.LECIT_MODEL), config.LECIT_MODEL));
}
