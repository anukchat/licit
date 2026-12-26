import type { Block, Source } from "@lecit/domain";

export type Fetched = { bytes: Uint8Array; contentType: string };

export interface SourceConnector {
  fetch(source: Source): Promise<Fetched>;
}

export interface DocumentParser {
  parse(document: Fetched): Promise<Block[]>;
  /** The document as a page without scripts, each block findable as `lecit-<id>`. */
  annotate(document: Fetched, options: { marked: string[]; url: string }): Promise<string>;
}
