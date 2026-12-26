import type { Quote } from "@lecit/domain";
import { createContext, useContext } from "react";
import type { MatterView, WatchedSource } from "../api.ts";

export type Matter = {
  view: MatterView | undefined;
  sources: WatchedSource[];
  open: Quote | undefined;
  show: (quote: Quote) => void;
};

export const MatterContext = createContext<Matter | undefined>(undefined);

export function useMatter() {
  const matter = useContext(MatterContext);
  if (!matter) throw new Error("No matter in view.");
  return matter;
}
