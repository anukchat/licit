import { setTimeout } from "node:timers/promises";
import type { Decider } from "@lecit/ports";
import { z } from "zod";

const Answers = z.object({ answers: z.record(z.string(), z.object({ noul: z.number() })) });

type Options = {
  apiKey: string;
  model?: string;
  fetch?: typeof fetch;
  /** Times to wait and ask again when the quota is used up; a person waiting gets none. */
  retries?: number;
  wait?: (ms: number) => Promise<unknown>;
};

// Both services take named questions and answer with a probability; only the envelope differs.
type Service = {
  url: string;
  headers: (apiKey: string) => Record<string, string>;
  model: string;
  content: "input" | "state";
};

export const geminiDecider = (options: Options) =>
  decider(options, {
    url: "https://generativelanguage.googleapis.com/v1beta/decisions",
    headers: (apiKey) => ({ "x-goog-api-key": apiKey }),
    model: "gemini-decision-2",
    content: "input",
  });

export const jevDecider = (options: Options) =>
  decider(options, {
    url: "https://api.typesafe.ai/v1/systemone",
    headers: (apiKey) => ({ authorization: `Bearer ${apiKey}` }),
    model: "jev-latest",
    content: "state",
  });

function decider(options: Options, service: Service): Decider {
  const { apiKey, model = service.model, retries = 0, wait = setTimeout } = options;
  const send = options.fetch ?? fetch;
  return {
    async yes(input, questions) {
      const ask = () =>
        send(service.url, {
          method: "POST",
          headers: { ...service.headers(apiKey), "content-type": "application/json" },
          body: JSON.stringify({
            model,
            [service.content]: input,
            questions: Object.fromEntries(
              Object.entries(questions).map(([key, instructions]) => [
                key,
                { type: "noul", instructions },
              ]),
            ),
          }),
          signal: AbortSignal.timeout(30_000),
        });
      let response = await ask();
      for (let tried = 0; response.status === 429 && tried < retries; tried++) {
        const told = /retry in (\d+(?:\.\d+)?)s/i.exec(await response.text())?.[1];
        await wait((Math.ceil(Number(told ?? 60)) + 1) * 1000);
        response = await ask();
      }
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
