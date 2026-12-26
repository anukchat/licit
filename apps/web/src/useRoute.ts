import { useCallback, useSyncExternalStore } from "react";

export type Route = { page: "new" } | { page: "watches" } | { page: "matter"; id: string };

const subscribe = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

const parse = (hash: string): Route => {
  if (hash === "#/watches") return { page: "watches" };
  const id = /^#\/matters\/(.+)$/.exec(hash)?.[1];
  return id ? { page: "matter", id } : { page: "new" };
};

export const href = {
  new: "#/",
  watches: "#/watches",
  matter: (id: string) => `#/matters/${id}`,
};

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  /** Renames the address without adding a step to go back to. */
  const replace = useCallback((to: string) => {
    window.history.replaceState(null, "", to);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, []);
  return { route: parse(hash), replace };
}
