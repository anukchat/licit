import type { Models } from "@earendil-works/pi-ai/models";
import type { ModelRef } from "@earendil-works/pi-durable";
import type { ExecutionEnv } from "@earendil-works/pi-durable/env";
import { decisionChecker, htmlParser, llmChecker, piHost } from "@lecit/adapters";
import {
  catalogue,
  createResearch,
  createWatch,
  judged,
  RESEARCH_AGENT,
  researchAgent,
} from "@lecit/core";
import type { Decider, Library, Records, SourceConnector } from "@lecit/ports";

export type Parts = {
  records: Records;
  connector: SourceConnector;
  models: Models;
  model: ModelRef;
  directory: string;
  computer?: ExecutionEnv | undefined;
  library?: Library | undefined;
  decider?: Decider | undefined;
};

/** The one place that picks adapters. */
export function wire({
  records,
  connector,
  models,
  model,
  directory,
  computer,
  library,
  decider,
}: Parts) {
  const reading = { records, connector, parser: htmlParser() };
  const agent = researchAgent({
    ...reading,
    catalogue,
    checker: decider ? decisionChecker(decider) : llmChecker(models, model),
    computer: computer !== undefined,
    ...(library && { library: decider ? judged(library, decider) : library }),
  });
  const agents = { [RESEARCH_AGENT]: agent };
  const host = piHost({ directory, agents, models, model, ...(computer && { computer }) });
  const research = createResearch({
    today: () => new Date().toISOString().slice(0, 10),
    records,
    host,
    onError: (error) => console.error(error),
  });
  const watch = createWatch({
    ...reading,
    catalogue,
    recheck: async (matterId, prompt) =>
      (await research.reply(matterId, prompt, { from: "watch" })).settled,
    onError: (error) => console.error(error),
  });
  return { records, research, watch, host };
}
