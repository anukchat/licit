CREATE TABLE "citations" (
	"source" text NOT NULL,
	"doc" text NOT NULL,
	"target" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passages" (
	"id" text NOT NULL,
	"doc" text NOT NULL,
	"seq" integer NOT NULL,
	"path" text[] NOT NULL,
	"heading" text NOT NULL,
	"text" text NOT NULL,
	"tags" text[] NOT NULL,
	"words" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('english', heading), 'A') || to_tsvector('english', text)) STORED
);
--> statement-breakpoint
CREATE INDEX "citations_doc_index" ON "citations" USING btree ("doc");--> statement-breakpoint
CREATE INDEX "citations_target_prefix" ON "citations" USING btree ("target" text_pattern_ops);--> statement-breakpoint
CREATE INDEX "passages_doc_index" ON "passages" USING btree ("doc");--> statement-breakpoint
CREATE INDEX "passages_id_prefix" ON "passages" USING btree ("id" text_pattern_ops);--> statement-breakpoint
CREATE INDEX "passages_words_index" ON "passages" USING gin ("words");