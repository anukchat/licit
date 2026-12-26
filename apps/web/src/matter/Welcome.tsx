import { useAgent, useCopilotKit } from "@copilotkit/react-core/v2";
import { ArrowRight } from "lucide-react";

const EXAMPLES = [
  {
    title: "Contractor payments in 2026",
    question:
      "My client pays independent contractors. From what amount must they file a 1099-NEC for 2026 payments?",
  },
  {
    title: "Rent paid to a landlord",
    question: "Does a business have to report rent it pays to an individual landlord for 2026?",
  },
  {
    title: "What changed for 2026",
    question: "Did the 1099-MISC reporting threshold change for 2026, and which law changed it?",
  },
];

export function Welcome() {
  const { agent } = useAgent({ agentId: "research" });
  const { copilotkit } = useCopilotKit();
  const ask = (content: string) => {
    agent.addMessage({ id: crypto.randomUUID(), role: "user", content });
    // The hook and the core type the agent against different copies of zod.
    void copilotkit.runAgent({ agent } as unknown as Parameters<typeof copilotkit.runAgent>[0]);
  };

  return (
    <div className="welcome">
      <p className="eyebrow">US federal information returns</p>
      <h1>What do you need to know?</h1>
      <p className="lead">
        Describe the case below. Lecit reads the statute, the regulation and the IRS instructions,
        checks every statement against the exact passage, and keeps watching for changes.
      </p>
      <ul>
        {EXAMPLES.map((example) => (
          <li key={example.title}>
            <button type="button" onClick={() => ask(example.question)}>
              <strong>
                {example.title} <ArrowRight size={14} aria-hidden />
              </strong>
              <span>{example.question}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
