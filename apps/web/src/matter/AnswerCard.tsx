import type { Answer, Quote } from "@lecit/domain";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { layerLabel } from "../format.ts";
import { useMatter } from "./context.ts";

function Citation({ quote }: { quote: Quote }) {
  const { view, open, show } = useMatter();
  const snapshot = view?.snapshots.find((item) => item.id === quote.snapshotId);
  const active = open?.snapshotId === quote.snapshotId && open.blockId === quote.blockId;
  return (
    <button
      type="button"
      className={`cite ${snapshot?.layer ?? ""}`}
      aria-pressed={active}
      title={quote.text.slice(0, 400)}
      onClick={() => show(quote)}
    >
      <span className="layer">{snapshot && layerLabel[snapshot.layer]}</span>
      {snapshot?.title ?? quote.snapshotId} <span className="block">¶ {quote.blockId}</span>
    </button>
  );
}

export function AnswerCard({ answer }: { answer: Answer }) {
  const verified = answer.claims.filter((claim) => claim.status === "supported").length;
  const all = verified === answer.claims.length;
  return (
    <article className="answer">
      <header className={all ? "all" : "partial"}>
        {all ? <ShieldCheck size={16} aria-hidden /> : <ShieldAlert size={16} aria-hidden />}
        {verified} of {answer.claims.length} statements verified against their sources
      </header>
      <ol>
        {answer.claims.map((claim) => (
          <li key={claim.text} className={claim.status}>
            <p>{claim.text}</p>
            {claim.problems.map((problem) => (
              <p key={problem} className="problem">
                Not verified: {problem}
              </p>
            ))}
            <div className="cites">
              {claim.quotes.map((quote) => (
                <Citation key={`${quote.snapshotId}${quote.blockId}`} quote={quote} />
              ))}
            </div>
          </li>
        ))}
      </ol>
    </article>
  );
}
