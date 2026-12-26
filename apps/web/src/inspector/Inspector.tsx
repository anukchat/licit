import { X } from "lucide-react";
import { useState } from "react";
import { useMatter } from "../matter/context.ts";
import { ClaimMap } from "./ClaimMap.tsx";
import { SourceView } from "./SourceView.tsx";

const TABS = { source: "Source", map: "Map" } as const;

export function Inspector({ shown, close }: { shown: boolean; close: () => void }) {
  const [tab, setTab] = useState<keyof typeof TABS>("source");
  const { show } = useMatter();

  return (
    <aside className={shown ? "inspector shown" : "inspector"}>
      <header>
        <div role="tablist">
          {Object.entries(TABS).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key as keyof typeof TABS)}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="close" aria-label="Close sources" onClick={close}>
          <X size={18} />
        </button>
      </header>
      {tab === "source" ? (
        <SourceView />
      ) : (
        <ClaimMap
          onOpen={(quote) => {
            show(quote);
            setTab("source");
          }}
        />
      )}
    </aside>
  );
}
