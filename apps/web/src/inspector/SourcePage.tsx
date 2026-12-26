import type { Snapshot } from "@lecit/domain";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { quoteWords } from "../address.ts";
import { api, type Shown } from "../api.ts";
import { liveLink, passageKey, passages } from "../citations.ts";
import { day, layerLabel } from "../format.ts";
import { useMatter } from "../matter/context.ts";
import { SectionText } from "./SectionText.tsx";

const PdfPages = lazy(() => import("./PdfPages.tsx"));

const caption: Record<Shown, string> = {
  page: "The publisher's page",
  pdf: "The publisher's PDF",
  text: "Saved text. The publisher's page could not be loaded",
};

type BodyProps = { snapshot: Snapshot; marked: string[]; focus: string; quote: string };

function Original({ snapshot, marked, focus, quote }: BodyProps) {
  const library = snapshot.sourceId.startsWith("library:");
  const [shown, setShown] = useState<Shown>();
  // A library page holds other ids, so only the open passage is asked for and marked.
  const asked = library ? focus : marked.join(",");
  const base = `/api/snapshots/${encodeURIComponent(snapshot.id)}`;

  useEffect(() => {
    let current = true;
    setShown(undefined);
    api
      .original(snapshot.id, asked)
      .then((found) => current && setShown(found))
      .catch(() => current && setShown("text"));
    return () => {
      current = false;
    };
  }, [snapshot.id, asked]);

  if (!shown) return <p className="quiet empty">Opening the original…</p>;
  return (
    <>
      <p className="quiet caption">
        {caption[shown]} · saved {day(snapshot.fetchedAt)}
      </p>
      {shown === "page" && (
        <iframe
          key={asked}
          title={snapshot.title}
          src={`${base}/page?mark=${asked}${library ? "" : `#lecit-${focus}`}`}
          sandbox="allow-scripts"
        />
      )}
      {shown === "pdf" && (
        <Suspense fallback={<p className="quiet empty">Opening the PDF…</p>}>
          <PdfPages file={`${base}/pdf`} quote={quote} />
        </Suspense>
      )}
      {shown === "text" && <SectionText blocks={snapshot.blocks} marked={marked} focus={focus} />}
    </>
  );
}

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
  const step = (by: number) => {
    const next = all[(at + by + all.length) % all.length];
    if (next) show(next.quote);
  };
  const words = quoteWords(open.text);

  return (
    <div className="source">
      <div className="source-head">
        <div className="source-bar">
          <span className={`badge ${snapshot.layer}`}>{layerLabel[snapshot.layer]}</span>
          <div className="stepper">
            <button type="button" aria-label="Previous citation" onClick={() => step(-1)}>
              <ChevronLeft size={16} />
            </button>
            {at + 1} of {all.length}
            <button type="button" aria-label="Next citation" onClick={() => step(1)}>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
        <h2>{snapshot.title}</h2>
        <blockquote>{words.length > 180 ? `${words.slice(0, 180)}…` : words}</blockquote>
        <a href={liveLink(snapshot, words)} target="_blank" rel="noreferrer">
          Open on the official site <ExternalLink size={12} aria-hidden />
        </a>
      </div>
      <Original
        key={snapshot.id}
        snapshot={snapshot}
        marked={marked}
        focus={open.blockId}
        quote={words}
      />
    </div>
  );
}
