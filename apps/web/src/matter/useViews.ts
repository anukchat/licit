import { useAgent } from "@copilotkit/react-core/v2";
import { StepView } from "@lecit/domain";

export function parseView(result: unknown): StepView | undefined {
  if (typeof result !== "string" || !result.startsWith("{")) return;
  return StepView.safeParse(JSON.parse(result)).data;
}

/** What the steps of this thread have found so far. */
export function useViews(): StepView[] {
  const { agent } = useAgent({ agentId: "research" });
  return agent.messages.flatMap((message) => {
    const view = message.role === "tool" ? parseView(message.content) : undefined;
    return view ? [view] : [];
  });
}
