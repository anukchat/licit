import { useEffect, useState } from "react";
import { api } from "./api.ts";
import { MatterView } from "./matter/MatterView.tsx";
import { Rail } from "./Rail.tsx";
import { useDarkClass } from "./useDarkClass.ts";
import { usePoll } from "./usePoll.ts";
import { href, useRoute } from "./useRoute.ts";
import { Watches } from "./watches/Watches.tsx";

export function App() {
  useDarkClass();
  const { route, replace } = useRoute();
  const matters = usePoll(api.matters, "matters", 3000);
  const sources = usePoll(api.sources, "sources", 15000);
  const [draft, setDraft] = useState(() => crypto.randomUUID());
  const [menu, setMenu] = useState(false);
  const id = route.page === "matter" ? route.id : draft;
  const saved = matters.data?.some((matter) => matter.id === draft);

  // Once a new question is saved it gets its own address, and the next one a fresh thread.
  useEffect(() => {
    if (!saved) return;
    if (route.page === "new") replace(href.matter(draft));
    else if (route.page === "matter" && route.id === draft) setDraft(crypto.randomUUID());
  }, [saved, route, draft, replace]);

  return (
    <div className="app">
      <Rail
        matters={matters.data}
        error={matters.error}
        route={route}
        open={menu}
        setOpen={setMenu}
      />
      {route.page === "watches" ? (
        <Watches sources={sources.data} matters={matters.data ?? []} error={sources.error} />
      ) : (
        <MatterView
          key={id}
          id={id}
          isNew={route.page === "new"}
          saved={matters.data?.some((matter) => matter.id === id) ?? false}
          sources={sources.data ?? []}
        />
      )}
    </div>
  );
}
