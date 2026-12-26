import type { Decider } from "@lecit/ports";
import { z } from "zod";

const URL = "https://generativelanguage.googleapis.com/v1beta/decisions";

const Answers = z.object({ answers: z.record(z.string(), z.object({ noul: z.number() })) });

export function geminiDecider(options: {
  apiKey: string;
  model?: string;
  fetch?: typeof fetch;
}): Decider {
  const { apiKey, model = "gemini-decision-2" } = options;
  const send = options.fetch ?? fetch;
  return {
    async yes(input, questions) {
      const response = await send(URL, {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify({
          model,
          input,
          questions: Object.fromEntries(
            Object.entries(questions).map(([key, instructions]) => [
              key,
              { type: "noul", instructions },
            ]),
          ),
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 300);
        throw new Error(`The decision model refused (${response.status}): ${detail}`);
      }
      const { answers } = Answers.parse(await response.json());
      return Object.fromEntries(
        Object.keys(questions).map((key) => {
          const answer = answers[key];
          if (!answer) throw new Error(`The decision model gave no answer to ${key}.`);
          return [key, answer.noul];
        }),
      );
    },
  };
}
