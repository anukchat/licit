import type { StepView } from "@lecit/domain";

type Provision = Extract<StepView, { kind: "provision" }>;

export type Link = Pick<Provision, "address" | "heading" | "changedBy" | "cites"> & {
  changes: string[];
};

const covers = (whole: string, part: string) => part === whole || part.startsWith(`${whole}/`);

/** The cited sections that lead to one another, or that a later law changed. */
export function links(views: StepView[], cited: string[]): Link[] {
  const read = new Map(
    views.flatMap((view) => (view.kind === "provision" ? [[view.address, view] as const] : [])),
  );
  const relied = [...read.values()].filter((view) =>
    cited.some((address) => covers(view.address, address) || covers(address, view.address)),
  );
  return relied
    .map(({ address, heading, changedBy, cites }) => {
      const reached = relied.filter(
        (other) => other.address !== address && cites.some((id) => covers(other.address, id)),
      );
      const amends = (other: Provision) => other.changedBy.some((c) => covers(address, c.address));
      return {
        address,
        heading,
        changedBy,
        cites: reached.filter((other) => !amends(other)).map((other) => other.address),
        changes: reached.filter(amends).map((other) => other.address),
      };
    })
    .filter((link) => link.cites.length + link.changes.length + link.changedBy.length > 0);
}
