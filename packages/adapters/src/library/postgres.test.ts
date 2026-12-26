import { describeLibrary } from "@lecit/ports/testing";
import { afterAll, describe, it } from "vitest";
import { openPostgresLibrary } from "./postgres.ts";

const url = process.env.DATABASE_URL;
if (url) {
  const library = openPostgresLibrary(url);
  describeLibrary("postgres", () => library);
  afterAll(async () => (await library).close());
} else {
  describe.skip("postgres library", () => it("needs DATABASE_URL", () => {}));
}
