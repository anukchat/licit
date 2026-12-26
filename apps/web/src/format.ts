import type { Layer, Matter } from "@lecit/domain";

export const statusLabel: Record<Matter["status"], string> = {
  researching: "Researching",
  needs_input: "Needs your answer",
  answered: "Answered",
  failed: "Could not finish",
  outdated: "Out of date",
};

export const layerLabel: Record<Layer, string> = {
  statute: "Statute",
  regulation: "Regulation",
  guidance: "IRS guidance",
  court: "Court decision",
};

export const layers = Object.keys(layerLabel) as Layer[];

export const day = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
