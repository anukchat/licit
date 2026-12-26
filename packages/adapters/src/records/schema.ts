import { boolean, index, jsonb, pgTable, serial, text } from "drizzle-orm/pg-core";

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
