import { useRenderTool } from "@copilotkit/react-core/v2";
import type { StepView } from "@lecit/domain";
import { BookOpen, History, Loader, Search } from "lucide-react";
import { z } from "zod";
import { addressLabel } from "../address.ts";
import { parseView } from "./useViews.ts";

function Searched({ words, view }: { words: string | undefined; view: StepView | undefined }) {
  const items = view?.kind === "matches" ? view.items : undefined;
  return (
    <section className="card">
      <header>
        <Search size={15} aria-hidden />
        <span>
          Searched the law for <strong>“{words}”</strong>
        </span>
        {items ? (
          <span className="count">{items.length} found</span>
        ) : (
          <Loader className="spin" size={14} aria-label="Searching" />
        )}
      </header>
      {items && items.length > 0 && (
        <ul>
          {items.slice(0, 3).map((item) => (
            <li key={item.address}>
              <span className="cite">{addressLabel(item.address)}</span>
              <span className="quiet">{item.heading}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Read({ address, view }: { address: string | undefined; view: StepView | undefined }) {
  const found = view?.kind === "provision" ? view : undefined;
  return (
    <section className="card">
      <header>
        <BookOpen size={15} aria-hidden />
        <span>
          Read <strong>{addressLabel(address ?? "")}</strong>
        </span>
        {!view && <Loader className="spin" size={14} aria-label="Reading" />}
      </header>
      {found && (
        <>
          {found.heading && <p className="card-title">{found.heading}</p>}
          <p className="excerpt">{found.excerpt}</p>
          {found.changedBy.map((change) => (
            <p key={change.address} className="changed-by">
              <History size={14} aria-hidden />
              <span>
                Changed by <strong>{addressLabel(change.address)}</strong>
                {change.applies && `. It ${change.applies}`}
              </span>
            </p>
          ))}
        </>
      )}
    </section>
  );
}

export function useLawRenderers() {
  useRenderTool({
    name: "search_library",
    parameters: z.object({ words: z.string() }),
    group: false,
    render: ({ parameters, result }) => (
      <Searched words={parameters.words} view={parseView(result)} />
    ),
  });
  useRenderTool({
    name: "read_provision",
    parameters: z.object({ address: z.string() }),
    group: false,
    render: ({ parameters, result }) => (
      <Read address={parameters.address} view={parseView(result)} />
    ),
  });
}
