import { localEmbedder, openPostgresLibrary } from "@lecit/adapters";
import { config } from "./config.ts";

/** The library as configured. */
export const openLibrary = () =>
  openPostgresLibrary(config.DATABASE_URL, {
    ...(config.LECIT_MEANING && { embedder: localEmbedder() }),
  });
