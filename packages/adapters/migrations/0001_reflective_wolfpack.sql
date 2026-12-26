CREATE TABLE "entries" (
	"seq" serial PRIMARY KEY NOT NULL,
	"matter_id" text NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX "entries_matter_id_seq_index" ON "entries" USING btree ("matter_id","seq");