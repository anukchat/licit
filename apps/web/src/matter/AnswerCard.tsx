import type { Answer, Quote } from "@lecit/domain";
import { Check, Copy, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { quoteWords } from "../address.ts";
import { asText, passageKey, passages } from "../citations.ts";
import { layerLabel } from "../format.ts";
import { Connections } from "./Connections.tsx";
import { useMatter } from "./context.ts";

function useSource(quote: Quote) {
  const { view, open, show } = useMatter();
  return {
    snapshot: view?.snapshots.find((item) => item.id === quote.snapshotId),
    active: open !== undefined && passageKey(open) === passageKey(quote),
    show: () => show(quote),
  };
}

function Mark({ number, quote }: { number: number; quote: Quote }) {
  const { snapshot, active, show } = useSource(quote);
  const words = quoteWords(quote.text);
  return (
    <sup className="mark">
      <button
        type="button"
        aria-pressed={active}
        aria-label={`Source ${number}: ${snapshot?.title}`}
        onClick={show}
      >
        {number}
      </button>
      <span className="preview" role="tooltip">
        <strong>{snapshot?.title}</strong>
        <span>“{words.length > 220 ? `${words.slice(0, 220)}…` : words}”</span>
      </span>
    </sup>
  );
}

function Reference({ number, quote }: { number: number; quote: Quote }) {
  const { snapshot, active, show } = useSource(quote);
  return (
    <li>
      <button type="button" className={snapshot?.layer} aria-pressed={active} onClick={show}>
        <span className="number">{number}</span>
        <span className="layer">{snapshot && layerLabel[snapshot.layer]}</span>
        <span>{snapshot?.title}</span>
        <span className="quiet excerpt">“{quoteWords(quote.text)}”</span>
      </button>
    </li>
  );
}

export function AnswerCard({ answer }: { answer: Answer }) {
  const { view } = useMatter();
  const [copied, setCopied] = useState(false);
  const verified = answer.claims.filter((claim) => claim.status === "supported").length;
  const all = verified === answer.claims.length;
  const list = passages(answer);
  const numberOf = new Map(list.map((item) => [passageKey(item.quote), item.number]));
  const copy = async () => {
    await navigator.clipboard.writeText(asText(answer, view?.snapshots ?? []));
    setCopied(true);
  };

  return (
    <article className="answer">
      <header className={all ? "all" : "partial"}>
        {all ? <ShieldCheck size={16} aria-hidden /> : <ShieldAlert size={16} aria-hidden />}
        <span>
          {all
            ? "Every statement was checked against its source"
            : `${verified} of ${answer.claims.length} statements confirmed. Check the others yourself.`}
        </span>
        <button type="button" onClick={copy}>
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </header>
      <div className="claims">
        {answer.claims.map((claim, index) => (
          <section key={claim.text} className={claim.status}>
            {index < 2 && <h3>{index === 0 ? "Short answer" : "Why"}</h3>}
            <p>
              {claim.text}
              {claim.quotes.map((quote) => (
                <Mark
                  key={passageKey(quote)}
                  number={numberOf.get(passageKey(quote)) ?? 0}
                  quote={quote}
                />
              ))}
            </p>
            {claim.status === "unsupported" && (
              <p className="doubt">
                <strong>Unconfirmed.</strong> {claim.problems.join(" ")}
              </p>
            )}
          </section>
        ))}
      </div>
      <Connections />
      {list.length > 0 && (
        <ol className="references">
          {list.map((item) => (
            <Reference key={item.number} {...item} />
          ))}
        </ol>
      )}
    </article>
  );
}
