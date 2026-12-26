import { useEffect } from "react";

/** CopilotKit switches themes on a class, so mirror the system setting onto it. */
export function useDarkClass() {
  useEffect(() => {
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => document.documentElement.classList.toggle("dark", dark.matches);
    apply();
    dark.addEventListener("change", apply);
    return () => dark.removeEventListener("change", apply);
  }, []);
}
