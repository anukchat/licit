import { CopilotChat } from "@copilotkit/react-core/v2";
import { useStepRenderers } from "./steps.tsx";

export function Chat({ id }: { id: string }) {
  useStepRenderers();

  return (
    <CopilotChat
      agentId="research"
      threadId={id}
      className="chat"
      labels={{
        chatInputPlaceholder: "Ask a question, or answer Lecit's",
        chatDisclaimerText:
          "Lecit cites official US federal sources. Check them before you rely on an answer.",
      }}
    />
  );
}
