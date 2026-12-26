import { z } from "zod";

const modelRef = z
  .string({ error: "Set LECIT_MODEL to provider/model, such as anthropic/<model id>." })
  .regex(/^[^/]+\/.+$/)
  .transform((value) => {
    const [provider = "", ...rest] = value.split("/");
    return { provider, modelId: rest.join("/") };
  });

const Config = z.object({
  LECIT_MODEL: modelRef,
  /** Lets the research agent read the library that `pnpm library load` filled. */
  LECIT_LIBRARY: z.stringbool().default(false),
  /** Search also by meaning, with a model that runs here (downloaded on first use). */
  LECIT_MEANING: z.stringbool().default(true),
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
  /** Trial: judged search also reads what the best sections cite and what cites them. */
  LECIT_LINKS: z.stringbool().default(false),
  /** Lets TypeSafe's Jev decision model order search results and check answers. */
  JEV_API_KEY: z.string().optional(),
  /** A Postgres URL, or pglite:<directory> for an embedded database. */
  DATABASE_URL: z.string().default("postgres://lecit:lecit@127.0.0.1:5432/lecit"),
  LECIT_DATA: z.string().default("data"),
  /** Set when the server runs outside the repository, as in the desktop app. */
  LECIT_WEB: z.string().default("apps/web/dist"),
  LECIT_MIGRATIONS: z.string().optional(),
  /** Where the meaning model is downloaded to. */
  LECIT_MODELS: z.string().optional(),
  /** Heartbeat: how often cited sources are checked for change. */
  LECIT_WATCH_CRON: z.string().default("0 * * * *"),
  /** Image of the agent's computer; unset runs without one. */
  LECIT_COMPUTER_IMAGE: z.string().optional(),
  /** Path of microsandbox's msb; when set the computer is a microVM instead of a container. */
  LECIT_MSB: z.string().optional(),
  CLOAKBROWSER_LICENSE_KEY: z.string().optional(),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().default(8787),
});

const parsed = Config.safeParse(process.env);
if (!parsed.success) {
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = parsed.data;
