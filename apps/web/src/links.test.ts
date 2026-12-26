import type { StepView } from "@lecit/domain";
import { describe, expect, it } from "vitest";
import { links } from "./links.ts";

const read = (address: string, cites: string[] = [], changedBy: string[] = []): StepView => ({
  kind: "provision",
  address,
  heading: address,
  excerpt: "",
  cites,
  changedBy: changedBy.map((by) => ({ address: by, heading: by })),
});

describe("links", () => {
  const views = [
    read("/us/cfr/t26/s1.6041-1", ["/us/usc/t26/s6041/a", "/us/usc/t26/s9999"]),
    read("/us/usc/t26/s6041", [], ["/us/pl/119/21/s70433/a"]),
    read("/us/usc/t26/s1"),
  ];

  it("joins what the answer cites to what it rests on and what changed it", () => {
    const found = links(views, ["/us/cfr/t26/s1.6041-1", "/us/usc/t26/s6041"]);
    expect(found.map((item) => [item.address, item.cites, item.changedBy.length])).toEqual([
      ["/us/cfr/t26/s1.6041-1", ["/us/usc/t26/s6041"], 0],
      ["/us/usc/t26/s6041", [], 1],
    ]);
  });

  it("says that a law changes a section instead of relying on it", () => {
    const law = "/us/pl/119/21/s70433";
    const amending = read(law, ["/us/usc/t26/s6041"]);
    const found = links([...views, amending], ["/us/usc/t26/s6041", `${law}/a`]);
    expect(found.at(-1)).toMatchObject({ cites: [], changes: ["/us/usc/t26/s6041"] });
  });

  it("shows nothing when the sections are not connected", () => {
    expect(links(views, ["/us/usc/t26/s1"])).toEqual([]);
  });
});
