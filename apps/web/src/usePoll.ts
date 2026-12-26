import { useEffect, useState } from "react";

type State<T> = { scope: string; data?: T | undefined; error?: string; loaded: boolean };

/** Loads now and then every interval. A new `stamp` reloads early; a new `scope` starts over. */
export function usePoll<T>(load: () => Promise<T>, scope: string, interval = 4000, stamp = "") {
  const [state, setState] = useState<State<T>>({ scope, loaded: false });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `scope` stands for what `load` reads.
  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const data = await load();
        if (live) setState({ scope, data, loaded: true });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (live) setState((old) => ({ ...old, scope, error: message, loaded: true }));
      }
      if (live) timer = window.setTimeout(tick, interval);
    };
    void tick();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [scope, interval, stamp]);
  return state.scope === scope ? state : { scope, loaded: false, data: undefined };
}
