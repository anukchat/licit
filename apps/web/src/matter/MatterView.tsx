import { useAgent } from "@copilotkit/react-core/v2";
import type { Quote } from "@lecit/domain";
import { BookOpenText } from "lucide-react";
import { useState } from "react";
import { api, type WatchedSource } from "../api.ts";
import { statusLabel } from "../format.ts";
import { Inspector } from "../inspector/Inspector.tsx";
import { usePoll } from "../usePoll.ts";
import { Chat } from "./Chat.tsx";
import { MatterContext } from "./context.ts";
import { Welcome } from "./Welcome.tsx";

type AgentState = { matter?: { id: string; status: string }; answer?: { createdAt: string } };

type Props = { id: string; isNew: boolean; saved: boolean; sources: WatchedSource[] };

export function MatterView({ id, isNew, saved, sources }: Props) {
  const [fresh] = useState(isNew);
  const { agent } = useAgent({ agentId: "research" });
  const state = agent.state as AgentState | undefined;
  const stamp = `${state?.matter?.status} ${state?.answer?.createdAt}`;
  // A question not sent yet has nothing to load.
  const exists = saved || !fresh || state?.matter?.id === id;
  const load = async () => (exists ? api.matter(id) : undefined);
  const { data: view, error } = usePoll(load, id, 4000, `${exists} ${stamp}`);
  const [open, setOpen] = useState<Quote>();
  const [panel, setPanel] = useState(false);
  const show = (quote: Quote) => {
    setOpen(quote);
    setPanel(true);
  };
  const first = view?.answer?.claims.flatMap((claim) => claim.quotes)[0];

  return (
    <MatterContext.Provider value={{ view, sources, open: open ?? first, show }}>
      <main className="conversation">
        {view && (
          <header>
            <h1>{view.matter.question}</h1>
            <span className={`pill ${view.matter.status}`}>{statusLabel[view.matter.status]}</span>
            {first && (
              <button type="button" className="sources-toggle" onClick={() => setPanel(!panel)}>
                <BookOpenText size={16} aria-hidden /> Sources
              </button>
            )}
          </header>
        )}
        {error && <p className="problem">{error}</p>}
        {view?.matter.note && view.matter.status !== "needs_input" && (
          <p className={`note ${view.matter.status}`} role="status">
            {view.matter.note}
            {view.matter.status === "failed" && " Send a message to try again."}
          </p>
        )}
        {fresh && !view && agent.messages.length === 0 && <Welcome />}
        <Chat id={id} />
      </main>
      {view && first && <Inspector shown={panel} close={() => setPanel(false)} />}
    </MatterContext.Provider>
  );
}
