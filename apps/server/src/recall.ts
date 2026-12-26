import { within } from "@lecit/domain";

/** The share of the needed sections that the first `top` results reach. */
export const recall = (found: string[], needed: string[], top: number) =>
  needed.filter((section) => found.slice(0, top).some((id) => within(id, section))).length /
  needed.length;
