import { geminiDecider, jevDecider } from "@lecit/adapters";
import { config } from "./config.ts";

/** The decision model the keys allow, if any. */
export function decider(options: { retries?: number } = {}) {
  const { JEV_API_KEY: jev, GEMINI_API_KEY: gemini } = config;
  if (jev) return { name: "Jev", ...jevDecider({ apiKey: jev, ...options }) };
  if (gemini) return { name: "Gemini", ...geminiDecider({ apiKey: gemini, ...options }) };
}
