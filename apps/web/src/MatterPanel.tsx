import type { Quote, Snapshot } from "@lecit/domain";
import { useState } from "react";
import { api } from "./api.ts";
import { Composer } from "./Composer.tsx";
import { SourceView } from "./SourceView.tsx";
import { usePoll } from "./usePoll.ts";

const sameQuote = (a: Quote, b: Quote) => a.snapshotId === b.snapshotId && a.blockId === b.blockId;

export function MatterPanel({ id }: { id: string }) {
  const { data, error } = usePoll(() => api.matter(id), id);
  const [open, setOpen] = useState<Quote>();
  if (!data) return <main>{error ?? "Loading…"}</main>;

  const { matter, answer, snapshots, step } = data;
  const source = (quote: Quote): Snapshot | undefined =>
    snapshots.find((snapshot) => snapshot.id === quote.snapshotId);
  const shown = open && source(open);
  const cited = answer?.claims.flatMap((claim) => claim.quotes) ?? [];

  return (
    <>
      <main>
        <h1>{matter.question}</h1>
        {matter.status === "researching" && (
          <p className="note">Researching{step ? ` · ${step.replaceAll("_", " ")}` : ""}…</p>
        )}
        {matter.note && <p className="note">{matter.note}</p>}
        {answer?.claims.map((claim) => (
          <section key={claim.text} className={`claim ${claim.status}`}>
            <p>{claim.text}</p>
            {claim.problems.map((problem) => (
              <p key={problem} className="error">
                {problem}
              </p>
            ))}
            {claim.quotes.map((quote) => (
              <button
                key={`${quote.snapshotId}${quote.blockId}`}
                type="button"
                className={open && sameQuote(open, quote) ? "cite active" : "cite"}
                onClick={() => setOpen(quote)}
              >
                {source(quote)?.title} · {quote.blockId}
              </button>
            ))}
          </section>
        ))}
        {matter.status !== "researching" && (
          <Composer label="Reply" action="Send" send={(text) => api.reply(id, text)} />
        )}
      </main>
      {shown && open && <SourceView snapshot={shown} open={open} cited={cited} />}
    </>
  );
}
