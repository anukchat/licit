ALTER TABLE "passages" drop column "words";--> statement-breakpoint
ALTER TABLE "passages" ADD COLUMN "words" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('english', translate(heading, E'\u201C\u201D\u2018\u2019\u2014\u2013\u00A7\u00A0\u2009\u2002\u2003\u202F', '            ')), 'A') || to_tsvector('english', translate(text, E'\u201C\u201D\u2018\u2019\u2014\u2013\u00A7\u00A0\u2009\u2002\u2003\u202F', '            '))) STORED;--> statement-breakpoint
CREATE INDEX "passages_words_index" ON "passages" USING gin ("words");
