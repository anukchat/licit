import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { liveLink, passageKey, passages } from "../citations.ts";
import { day, layerLabel } from "../format.ts";
import { useMatter } from "../matter/context.ts";

/** The page as it was downloaded, scrolled to the passage. */
export function SourcePage() {
  const { view, open, show } = useMatter();
  const snapshot = view?.snapshots.find((item) => item.id === open?.snapshotId);
  if (!view?.answer || !snapshot || !open) {
    return <p className="quiet empty">Pick a citation to read it here.</p>;
  }

  const all = passages(view.answer);
  const at = all.findIndex((item) => passageKey(item.quote) === passageKey(open));
  const marked = all
    .filter((item) => item.quote.snapshotId === snapshot.id)
    .map((item) => item.quote.blockId);
  const src = `/api/snapshots/${encodeURIComponent(snapshot.id)}/page?mark=${marked.join(",")}#lecit-${open.blockId}`;
  const step = (by: number) => {
    const next = all[(at + by + all.length) % all.length];
    if (next) show(next.quote);
  };

  return (
    <div className="source">
      <div className="source-head">
        <span className={`badge ${snapshot.layer}`}>{layerLabel[snapshot.layer]}</span>
        <h2>{snapshot.title}</h2>
        <p className="quiet">
          Official page as downloaded on {day(snapshot.fetchedAt)} ·{" "}
          <a href={liveLink(snapshot, open.text)} target="_blank" rel="noreferrer">
            Highlight on the live site <ExternalLink size={12} aria-hidden />
          </a>
        </p>
        <div className="stepper">
          <button type="button" aria-label="Previous source" onClick={() => step(-1)}>
            <ChevronLeft size={16} />
          </button>
          Source {at + 1} of {all.length}
          <button type="button" aria-label="Next source" onClick={() => step(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <iframe key={src} title={snapshot.title} src={src} sandbox="allow-scripts" />
    </div>
  );
}
