import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";

export const PROVIDERS = [
  { id: "anthropic", name: "Anthropic", key: "ANTHROPIC_API_KEY" },
  { id: "openai", name: "OpenAI", key: "OPENAI_API_KEY" },
  { id: "google", name: "Google Gemini", key: "GEMINI_API_KEY" },
  { id: "openrouter", name: "OpenRouter", key: "OPENROUTER_API_KEY" },
  { id: "freeai", name: "FreeAI", key: "FREEAI_API_KEY" },
  { id: "groq", name: "Groq", key: "GROQ_API_KEY" },
  { id: "xai", name: "xAI", key: "XAI_API_KEY" },
  { id: "mistral", name: "Mistral", key: "MISTRAL_API_KEY" },
  { id: "deepseek", name: "DeepSeek", key: "DEEPSEEK_API_KEY" },
];

export const BROWSER_KEY = "CLOAKBROWSER_LICENSE_KEY";
// A database URL can hold a password, so it is kept like a key.
const OTHER_SECRETS = [BROWSER_KEY, "JEV_API_KEY", "DATABASE_URL"];
export const DOCKER_IMAGE = "lecit-computer";
export const PUBLISHED_IMAGE = "ghcr.io/anukchat/licit-computer:latest";

/** A microVM cannot see images built with Docker, so it uses the published one. */
export function computerImage(wanted: string | undefined, msb: string | undefined) {
  if (!msb) return wanted || DOCKER_IMAGE;
  return !wanted || wanted === DOCKER_IMAGE ? PUBLISHED_IMAGE : wanted;
}
const SECRETS = [...PROVIDERS.map((provider) => provider.key), ...OTHER_SECRETS];

const on = (value: string | undefined) => /^(true|1|yes|on)$/i.test(value ?? "");

export type Env = Record<string, string | undefined>;
export type Cipher = { encrypt(text: string): string; decrypt(stored: string): string };

export const SCHEDULES = [
  { cron: "0 * * * *", name: "Every hour" },
  { cron: "0 */6 * * *", name: "Every 6 hours" },
  { cron: "0 3 * * *", name: "Once a day" },
];

export type Saved = {
  model?: string;
  computer?: boolean;
  library?: boolean;
  watch?: string;
  secrets: Record<string, string>;
};

export type Change = {
  model: string;
  computer: boolean;
  library: boolean;
  watch: string;
  /** Only the keys being replaced; an empty string removes the saved one. */
  secrets: Record<string, string>;
};

export type View = {
  model: string;
  computer: boolean;
  library: boolean;
  watch: string;
  schedules: typeof SCHEDULES;
  keys: Record<string, "saved" | "env" | undefined>;
  providers: typeof PROVIDERS;
  encrypted: boolean;
  /** Undefined where the app cannot start itself at login. */
  login?: boolean | undefined;
  database?: string | undefined;
  problem?: string | undefined;
};

export function readEnvFile(file: string): Env {
  return existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
}

export function loadSaved(file: string): Saved {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { secrets: {} };
}

export function applyChange(saved: Saved, change: Change, cipher: Cipher): Saved {
  const secrets = { ...saved.secrets };
  for (const [name, value] of Object.entries(change.secrets)) {
    if (!SECRETS.includes(name)) continue;
    if (value) secrets[name] = cipher.encrypt(value);
    else delete secrets[name];
  }
  const { model, computer, library, watch } = change;
  return { model, computer, library, watch, secrets };
}

export function writeSaved(file: string, saved: Saved) {
  writeFileSync(file, JSON.stringify(saved, null, 2), { mode: 0o600 });
}

/** What a .env file says, in the shape of a change to the saved settings. */
export function changeFromEnv(env: Env, current: View): Change {
  const image = env.LECIT_COMPUTER_IMAGE;
  return {
    model: env.LECIT_MODEL || current.model,
    computer: image === undefined ? current.computer : image !== "",
    library: env.LECIT_LIBRARY === undefined ? current.library : on(env.LECIT_LIBRARY),
    watch: env.LECIT_WATCH_CRON || current.watch,
    secrets: Object.fromEntries(SECRETS.flatMap((name) => (env[name] ? [[name, env[name]]] : []))),
  };
}

/** Saved settings win over the environment the app started with. */
export function serverEnv(base: Env, saved: Saved, cipher: Cipher, msb?: string): Env {
  const env: Env = { ...base, ...(msb && { LECIT_MSB: msb }) };
  if (saved.model) env.LECIT_MODEL = saved.model;
  if (saved.watch) env.LECIT_WATCH_CRON = saved.watch;
  if (saved.library !== undefined) env.LECIT_LIBRARY = String(saved.library);
  const computer = saved.computer ?? Boolean(env.LECIT_COMPUTER_IMAGE);
  env.LECIT_COMPUTER_IMAGE = computer ? computerImage(env.LECIT_COMPUTER_IMAGE, env.LECIT_MSB) : "";
  for (const [name, stored] of Object.entries(saved.secrets)) env[name] = cipher.decrypt(stored);
  return env;
}

export function view(base: Env, saved: Saved, encrypted: boolean): View {
  return {
    model: saved.model ?? base.LECIT_MODEL ?? "",
    computer: saved.computer ?? Boolean(base.LECIT_COMPUTER_IMAGE),
    library: saved.library ?? on(base.LECIT_LIBRARY),
    watch: saved.watch ?? base.LECIT_WATCH_CRON ?? "0 * * * *",
    schedules: SCHEDULES,
    keys: Object.fromEntries(
      SECRETS.map((name) => [name, saved.secrets[name] ? "saved" : base[name] ? "env" : undefined]),
    ),
    providers: PROVIDERS,
    encrypted,
  };
}
