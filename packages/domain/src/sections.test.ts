import { describe, expect, it } from "vitest";
import { chunks, sectionOf } from "./sections.ts";

const passage = (id: string, text: string, path = ["§ 1. Title"]) => ({ id, text, path });

describe("sectionOf", () => {
  it.each([
    ["/us/usc/t26/s6041/a/1", "/us/usc/t26/s6041"],
    ["/us/cfr/t26/s1.6041-1/a", "/us/cfr/t26/s1.6041-1"],
    ["/us/pl/119/21/tVII/stA/ch4/schD/s70433/d/1", "/us/pl/119/21/tVII/stA/ch4/schD/s70433"],
    ["page#what-s-new", "page#what-s-new"],
  ])("takes %s to %s", (id, section) => {
    expect(sectionOf(id)).toBe(section);
  });
});

describe("chunks", () => {
  it("joins a section's passages under its title and starts again when one is full", () => {
    const found = chunks(
      [
        passage("/us/usc/t26/s1/a", "alpha ".repeat(150)),
        passage("/us/usc/t26/s1/b", "beta ".repeat(150)),
        passage("/us/usc/t26/s2", "gamma", ["Title 26", "§ 2. Other"]),
      ],
      1000,
    );
    expect(found.map((chunk) => chunk.id)).toEqual([
      "/us/usc/t26/s1/a",
      "/us/usc/t26/s1/b",
      "/us/usc/t26/s2",
    ]);
    expect(found[1]?.text.startsWith("§ 1. Title\nbeta")).toBe(true);
    expect(found[2]?.text).toBe("Title 26 > § 2. Other\ngamma");
  });
});
