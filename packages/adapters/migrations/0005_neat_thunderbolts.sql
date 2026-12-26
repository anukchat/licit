CREATE TABLE "vectors" (
	"seq" serial PRIMARY KEY NOT NULL,
	"model" text NOT NULL,
	"doc" text NOT NULL,
	"id" text NOT NULL,
	"vector" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE INDEX "vectors_doc_index" ON "vectors" USING btree ("doc");--> statement-breakpoint
CREATE INDEX "vectors_model_seq_index" ON "vectors" USING btree ("model","seq");