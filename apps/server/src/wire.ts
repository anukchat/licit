import type { Models } from "@earendil-works/pi-ai/models";
import type { ModelRef } from "@earendil-works/pi-durable";
import type { ExecutionEnv } from "@earendil-works/pi-durable/env";
import { htmlParser, llmChecker, piHost } from "@lecit/adapters";
import { catalogue, createResearch, createWatch, RESEARCH_AGENT, researchAgent } from "@lecit/core";
import type { Records, SourceConnector } from "@lecit/ports";

export type Parts = {
  records: Records;
  connector: SourceConnector;
  models: Models;
  model: ModelRef;
  directory: string;
  computer?: ExecutionEnv | undefined;
};

/** The one place that picks adapters. */
export function wire({ records, connector, models, model, directory, computer }: Parts) {
  const steps = new Map<string, string>();
  const reading = { records, connector, parser: htmlParser() };
  const agent = researchAgent({
    ...reading,
    catalogue,
    checker: llmChecker(models, model),
    computer: computer !== undefined,
  });
  const agents = { [RESEARCH_AGENT]: agent };
  const host = piHost({ directory, agents, models, model, ...(computer && { computer }) });
  const research = createResearch({
    records,
    host,
    onStep: (matterId, tool) => steps.set(matterId, tool),
    onError: (error) => console.error(error),
  });
  const watch = createWatch({
    ...reading,
    catalogue,
    recheck: async (matterId, prompt) => (await research.reply(matterId, prompt)).settled,
    onError: (error) => console.error(error),
  });
  return { records, research, watch, steps, host };
}
