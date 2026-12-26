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
  /** A Postgres URL, or pglite:<directory> for an embedded database. */
  DATABASE_URL: z.string().default("postgres://lecit:lecit@127.0.0.1:5432/lecit"),
  LECIT_DATA: z.string().default("data"),
  /** Set when the server runs outside the repository, as in the desktop app. */
  LECIT_WEB: z.string().default("apps/web/dist"),
  LECIT_MIGRATIONS: z.string().optional(),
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
