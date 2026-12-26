import type { Models } from "@earendil-works/pi-ai/models";
import type { ModelRef } from "@earendil-works/pi-durable";
import { htmlParser, llmChecker, piHost } from "@lecit/adapters";
import { catalogue, createResearch, RESEARCH_AGENT, researchAgent } from "@lecit/core";
import type { Records, SourceConnector } from "@lecit/ports";

export type Parts = {
  records: Records;
  connector: SourceConnector;
  models: Models;
  model: ModelRef;
  directory: string;
};

/** The one place that picks adapters. */
export function wire({ records, connector, models, model, directory }: Parts) {
  const steps = new Map<string, string>();
  const agent = researchAgent({
    records,
    catalogue,
    connector,
    parser: htmlParser(),
    checker: llmChecker(models, model),
  });
  const host = piHost({ directory, agents: { [RESEARCH_AGENT]: agent }, models, model });
  const research = createResearch({
    records,
    host,
    onStep: (matterId, tool) => steps.set(matterId, tool),
    onError: (error) => console.error(error),
  });
  return { records, research, steps, host };
}
