import { z } from "zod";

const modelRef = z
  .string({ error: "Set LECIT_MODEL to provider/model, such as anthropic/<model id>." })
  .regex(/^[^/]+\/.+$/)
  .transform((value) => {
    const [provider = "", ...rest] = value.split("/");
    return { provider, modelId: rest.join("/") };
  });

export const config = z
  .object({
    LECIT_MODEL: modelRef,
    /** Lets the research agent read the library that `pnpm library load` filled. */
    LECIT_LIBRARY: z.stringbool().default(false),
    /** Search also by meaning, with a model that runs here (downloaded on first use). */
    LECIT_MEANING: z.stringbool().default(false),
    LECIT_EMBED_MODEL: z
      .enum([
        "Xenova/bge-small-en-v1.5",
        "Xenova/bge-base-en-v1.5",
        "Snowflake/snowflake-arctic-embed-m-v1.5",
      ])
      .default("Xenova/bge-small-en-v1.5"),
    /** Search also with the law's likely words for a question, asked of LECIT_MODEL. */
    LECIT_EXPAND: z.stringbool().default(false),
    /** Off leaves the outline out of judged search, to measure what it adds. */
    LECIT_OUTLINE: z.stringbool().default(true),
    /** Trial: a directory set up by `pnpm qmd` whose qmd index answers searches instead of ours. */
    LECIT_QMD: z.string().optional(),
    LECIT_QMD_RERANK: z.stringbool().default(true),
    /** Lets Google's decision model order search results and check answers. */
    GEMINI_API_KEY: z.string().optional(),
    /** TypeSafe's Jev decision model; used before Gemini when both keys are set. */
    JEV_API_KEY: z.string().optional(),
    DATABASE_URL: z.string().default("postgres://lecit:lecit@127.0.0.1:5432/lecit"),
    LECIT_DATA: z.string().default("data"),
    /** Heartbeat: how often cited sources are checked for change. */
    LECIT_WATCH_CRON: z.string().default("0 * * * *"),
    /** Image of the agent's computer; unset runs without one. */
    LECIT_COMPUTER_IMAGE: z.string().optional(),
    HOST: z.string().default("127.0.0.1"),
    PORT: z.coerce.number().default(8787),
  })
  .parse(process.env);
