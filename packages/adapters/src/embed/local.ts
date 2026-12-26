import type { Embedder } from "@lecit/ports";

const MODEL = "Xenova/bge-small-en-v1.5";
// The model was trained to have this before a question and nothing before a passage.
const ASKING = "Represent this sentence for searching relevant passages: ";

/** An embedding model that runs on this machine; nothing read is sent anywhere. */
export function localEmbedder(): Embedder {
  const load = async () => {
    const { pipeline } = await import("@huggingface/transformers");
    return pipeline("feature-extraction", MODEL, { dtype: "q8" });
  };
  let model: ReturnType<typeof load> | undefined;
  return {
    name: MODEL,
    async embed(texts, as) {
      if (!texts.length) return [];
      model ??= load();
      const run = await model;
      const given = as === "query" ? texts.map((text) => ASKING + text) : texts;
      const out = await run(given, { pooling: "cls", normalize: true });
      const size = out.data.length / texts.length;
      return texts.map((_, i) => Float32Array.from(out.data.slice(i * size, (i + 1) * size)));
    },
  };
}
