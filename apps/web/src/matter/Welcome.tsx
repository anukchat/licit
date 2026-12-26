import { ArrowRight } from "lucide-react";
import { useSend } from "./useSend.ts";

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
  const send = useSend();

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
            <button type="button" onClick={() => send(example.question)}>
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
