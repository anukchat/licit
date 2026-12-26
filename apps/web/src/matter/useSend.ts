import { useAgent, useCopilotKit } from "@copilotkit/react-core/v2";

/** Says something in the open thread, as if it had been typed. */
export function useSend() {
  const { agent } = useAgent({ agentId: "research" });
  const { copilotkit } = useCopilotKit();
  return (content: string) => {
    agent.addMessage({ id: crypto.randomUUID(), role: "user", content });
    // The hook and the core type the agent against different copies of zod.
    void copilotkit.runAgent({ agent } as unknown as Parameters<typeof copilotkit.runAgent>[0]);
  };
}
