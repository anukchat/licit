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

/** TypeSafe's Jev: named questions in, a probability for each out. */
export function jevDecider(options: Options): Decider {
  const { apiKey, model = "jev-latest", retries = 0, wait = setTimeout } = options;
  const send = options.fetch ?? fetch;
  return {
    async yes(input, questions) {
      const ask = () =>
        send("https://api.typesafe.ai/v1/systemone", {
          method: "POST",
          headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
          body: JSON.stringify({
            model,
            state: input,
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
