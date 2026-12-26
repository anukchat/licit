import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { day, layerLabel } from "../format.ts";
import { useMatter } from "../matter/context.ts";

const AROUND = 20;

export function SourceView() {
  const { view, open, show } = useMatter();
  const snapshot = view?.snapshots.find((item) => item.id === open?.snapshotId);
  const target = useRef<HTMLParagraphElement>(null);
  const [extra, setExtra] = useState({ before: 0, after: 0 });
  const where = `${open?.snapshotId}${open?.blockId}`;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `where` changes when the passage does.
  useEffect(() => {
    setExtra({ before: 0, after: 0 });
    target.current?.scrollIntoView({ block: "center" });
  }, [where]);

  if (!snapshot || !open) return <p className="quiet empty">Pick a citation to read it here.</p>;

  const quotes = view?.answer?.claims.flatMap((claim) => claim.quotes) ?? [];
  const here = quotes.filter((quote) => quote.snapshotId === snapshot.id);
  const order = snapshot.blocks.map((block) => block.id);
  const cited = [...new Set(here.map((quote) => quote.blockId))].sort(
    (a, b) => order.indexOf(a) - order.indexOf(b),
  );
  const at = order.indexOf(open.blockId);
  const from = Math.max(0, at - AROUND - extra.before);
  const to = at + AROUND + extra.after;
  const step = (by: number) => {
    const next = cited[(cited.indexOf(open.blockId) + by + cited.length) % cited.length];
    if (next) show({ ...open, blockId: next });
  };

  return (
    <div className="source">
      <div className="source-head">
        <span className={`badge ${snapshot.layer}`}>{layerLabel[snapshot.layer]}</span>
        <h2>{snapshot.title}</h2>
        <p className="quiet">
          In force text as saved on {day(snapshot.fetchedAt)} ·{" "}
          <a href={snapshot.url} target="_blank" rel="noreferrer">
            Original <ExternalLink size={12} aria-hidden />
          </a>
        </p>
        {cited.length > 1 && (
          <div className="stepper">
            <button type="button" aria-label="Previous cited passage" onClick={() => step(-1)}>
              <ChevronLeft size={16} />
            </button>
            Cited passage {cited.indexOf(open.blockId) + 1} of {cited.length}
            <button type="button" aria-label="Next cited passage" onClick={() => step(1)}>
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="paper">
        {from > 0 && (
          <button
            type="button"
            className="more"
            onClick={() => setExtra({ ...extra, before: extra.before + AROUND })}
          >
            Show earlier text
          </button>
        )}
        {snapshot.blocks.slice(from, to).map((block) => (
          <p
            key={block.id}
            ref={block.id === open.blockId ? target : undefined}
            className={
              block.id === open.blockId
                ? "marked current"
                : cited.includes(block.id)
                  ? "marked"
                  : undefined
            }
          >
            <span className="number">{block.id}</span>
            {block.text}
          </p>
        ))}
        {to < snapshot.blocks.length && (
          <button
            type="button"
            className="more"
            onClick={() => setExtra({ ...extra, after: extra.after + AROUND })}
          >
            Show later text
          </button>
        )}
      </div>
    </div>
  );
}
