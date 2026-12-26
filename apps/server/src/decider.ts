import { jevDecider } from "@lecit/adapters";
import { config } from "./config.ts";

/** The decision model, when its key is set. */
export function decider(options: { retries?: number } = {}) {
  const { JEV_API_KEY: jev } = config;
  if (jev) return { name: "Jev", ...jevDecider({ apiKey: jev, ...options }) };
}
