import { describe, expect, it } from "vitest";
import { localEmbedder } from "./local.ts";

const similarity = (a: Float32Array, b: Float32Array) =>
  a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);

// Downloads the model on first run, so it only runs when asked.
describe.skipIf(!process.env.LECIT_EMBED_TEST)("local embedder", () => {
  it("puts a question nearer the passage that answers it in other words", async () => {
    const embedder = localEmbedder();
    const [asked] = await embedder.embed(["rent I pay my landlord"], "query");
    const [rents, ships] = await embedder.embed(
      ["Payments of rent to a lessor shall be reported.", "Tonnage duties on foreign vessels."],
      "passage",
    );
    if (!asked || !rents || !ships) throw new Error("no vectors");
    expect(similarity(asked, rents)).toBeGreaterThan(similarity(asked, ships));
  }, 120_000);
});
