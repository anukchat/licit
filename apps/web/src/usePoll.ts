import { useEffect, useState } from "react";

/** Loads now and then every interval; `key` restarts it. */
export function usePoll<T>(load: () => Promise<T>, key: string, interval = 1500) {
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for what `load` reads.
  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const data = await load();
        if (live) setState({ key, data });
      } catch (error) {
        if (live) setState((old) => ({ ...old, key, error: String(error) }));
      }
      if (live) timer = window.setTimeout(tick, interval);
    };
    void tick();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [key, interval]);
  return state.key === key ? state : { key };
}
