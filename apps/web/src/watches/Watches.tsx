import type { Matter } from "@lecit/domain";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useState } from "react";
import { api, type WatchedSource } from "../api.ts";
import { day, layerLabel } from "../format.ts";
import { href } from "../useRoute.ts";

type Props = { sources: WatchedSource[] | undefined; matters: Matter[]; error: string | undefined };

export function Watches({ sources, matters, error }: Props) {
  const [checking, setChecking] = useState<"idle" | "asked" | "failed">("idle");
  const changed = matters.filter((matter) => matter.status === "answered" && matter.note);
  const check = async () => {
    try {
      await api.checkSources();
      setChecking("asked");
    } catch {
      setChecking("failed");
    }
  };

  return (
    <main className="watches">
      <header>
        <div>
          <h1>Watches</h1>
          <p className="quiet">
            Lecit rereads cited sources on a schedule and rechecks an answer when its passage
            changes.
          </p>
        </div>
        <button type="button" className="primary" onClick={check}>
          <RefreshCw size={15} aria-hidden /> Check now
        </button>
      </header>
      <p role="status" className="quiet">
        {checking === "asked" && "Check started. Changes will appear here."}
        {checking === "failed" && "Could not start the check."}
      </p>
      {error && <p className="problem">{error}</p>}
      {changed.length > 0 && (
        <section>
          <h2>Changes</h2>
          {changed.map((matter) => (
            <a key={matter.id} className="card change" href={href.matter(matter.id)}>
              <strong>{matter.note}</strong>
              <span>{matter.question}</span>
            </a>
          ))}
        </section>
      )}
      <section>
        <h2>Sources</h2>
        {!sources && !error && <p className="quiet">Loading…</p>}
        {sources?.map((source) => (
          <div key={source.id} className="card">
            <span className={`badge ${source.layer}`}>{layerLabel[source.layer]}</span>
            <a href={source.url} target="_blank" rel="noreferrer">
              <strong>{source.title}</strong> <ExternalLink size={12} aria-hidden />
            </a>
            <span className="quiet">
              {source.savedAt ? `Current version saved ${day(source.savedAt)}` : "Not read yet"}
              {" · "}
              {source.matterIds.length
                ? `Cited in ${source.matterIds.length} matter${source.matterIds.length > 1 ? "s" : ""}`
                : "No matter relies on it yet"}
            </span>
          </div>
        ))}
      </section>
    </main>
  );
}
