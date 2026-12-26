import { useState } from "react";
import { api } from "./api.ts";
import { Composer } from "./Composer.tsx";
import { MatterPanel } from "./MatterPanel.tsx";
import { usePoll } from "./usePoll.ts";

export function App() {
  const { data: matters = [], error } = usePoll(api.matters, "matters", 3000);
  const [selected, setSelected] = useState<string>();

  return (
    <div className="app">
      <nav>
        <button type="button" className="new" onClick={() => setSelected(undefined)}>
          New matter
        </button>
        <button type="button" onClick={() => void api.checkSources()}>
          Check sources now
        </button>
        {error && <p className="error">{error}</p>}
        {matters.map((matter) => (
          <button
            key={matter.id}
            type="button"
            className={matter.id === selected ? "active" : undefined}
            onClick={() => setSelected(matter.id)}
          >
            {matter.question}
            <small>{matter.status.replace("_", " ")}</small>
          </button>
        ))}
      </nav>
      {selected ? (
        <MatterPanel key={selected} id={selected} />
      ) : (
        <main>
          <h1>Ask about Form 1099</h1>
          <p className="note">Answers cite official US federal sources.</p>
          <Composer
            label="Your question"
            action="Ask"
            send={async (text) => setSelected((await api.ask(text)).id)}
          />
        </main>
      )}
    </div>
  );
}
