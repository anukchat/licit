import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => new Uint8Array(value),
});

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

export const passages = pgTable(
  "passages",
  {
    id: text().notNull(),
    doc: text().notNull(),
    seq: integer().notNull(),
    path: text().array().notNull(),
    heading: text().notNull(),
    text: text().notNull(),
    tags: text().array().notNull(),
    applies: text(),
    // Headings weigh more than the words under them.
    words: tsvector().generatedAlwaysAs(
      sql`setweight(to_tsvector('english', heading), 'A') || to_tsvector('english', text)`,
    ),
  },
  (table) => [
    index().on(table.doc),
    index("passages_id_prefix").using("btree", sql`${table.id} text_pattern_ops`),
    index().using("gin", table.words),
  ],
);

export const citations = pgTable(
  "citations",
  { source: text().notNull(), doc: text().notNull(), target: text().notNull() },
  (table) => [
    index().on(table.doc),
    index("citations_target_prefix").using("btree", sql`${table.target} text_pattern_ops`),
  ],
);

export const vectors = pgTable(
  "vectors",
  {
    seq: serial().primaryKey(),
    model: text().notNull(),
    doc: text().notNull(),
    id: text().notNull(),
    vector: bytea().notNull(),
  },
  (table) => [index().on(table.doc), index().on(table.model, table.seq)],
);

export const snapshots = pgTable(
  "snapshots",
  {
    id: text().primaryKey(),
    sourceId: text("source_id").notNull(),
    fetchedAt: text("fetched_at").notNull(),
    data: jsonb().notNull(),
  },
  (table) => [index().on(table.sourceId, table.fetchedAt)],
);

export const matters = pgTable("matters", {
  id: text().primaryKey(),
  createdAt: text("created_at").notNull(),
  data: jsonb().notNull(),
});

export const answers = pgTable("answers", {
  matterId: text("matter_id").primaryKey(),
  data: jsonb().notNull(),
});

export const sessions = pgTable("sessions", {
  id: text().primaryKey(),
  done: boolean().notNull(),
  data: jsonb().notNull(),
});

export const entries = pgTable(
  "entries",
  {
    seq: serial().primaryKey(),
    matterId: text("matter_id").notNull(),
    data: jsonb().notNull(),
  },
  (table) => [index().on(table.matterId, table.seq)],
);

export const originals = pgTable("originals", {
  snapshotId: text("snapshot_id").primaryKey(),
  contentType: text("content_type").notNull(),
  bytes: bytea().notNull(),
});
