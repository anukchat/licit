import type { Embedder } from "@lecit/ports";

// The models offered were trained to have this before a question and nothing before a passage.
const ASKING = "Represent this sentence for searching relevant passages: ";

/** An embedding model that runs on this machine; nothing read is sent anywhere. */
export function localEmbedder(model = "Xenova/bge-small-en-v1.5", cache?: string): Embedder {
  const load = async () => {
    const { env, pipeline } = await import("@huggingface/transformers");
    // The default is inside the package, which an installed app cannot write to.
    if (cache) env.cacheDir = cache;
    return pipeline("feature-extraction", model, { dtype: "q8" });
  };
  let loaded: ReturnType<typeof load> | undefined;
  return {
    name: model,
    async embed(texts, as) {
      if (!texts.length) return [];
      loaded ??= load();
      const run = await loaded;
      const given = as === "query" ? texts.map((text) => ASKING + text) : texts;
      const out = await run(given, { pooling: "cls", normalize: true });
      const size = out.data.length / texts.length;
      return texts.map((_, i) => Float32Array.from(out.data.slice(i * size, (i + 1) * size)));
    },
  };
}
