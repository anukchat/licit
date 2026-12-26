import type { Passage } from "@lecit/domain";
import type { Library } from "@lecit/ports";
import { describe, expect, it } from "vitest";
import { libraryAgent } from "./library.ts";

const passage = (id: string, text: string): Passage => ({
  id,
  doc: "d",
  path: ["Information at source"],
  text,
  tags: ["duty"],
  cites: ["/us/usc/t26/s6042"],
});

const library: Library = {
  put: async () => {},
  search: async (query) => (query === "none" ? [] : [passage("/s1/a", "x".repeat(900))]),
  sections: async () => [],
  get: async (id) =>
    id === "/nowhere"
      ? { under: [], citedBy: [], citedByTotal: 0 }
      : {
          under: [passage("/s1/a", "Payors shall file.")],
          citedBy: [
            {
              id: "/r1",
              path: ["Return of information"],
              tags: ["amends"],
              text: "Section 1 is amended by striking $600.",
              applies: "shall apply after 2025.",
            },
          ],
          citedByTotal: 7,
        },
};

const run = async (name: string, args: unknown) => {
  const tool = libraryAgent(library).tools.find((item) => item.name === name);
  if (!tool) throw new Error(name);
  const context = { sessionId: "s", signal: new AbortController().signal };
  return (await tool.execute(tool.parameters.parse(args), context)).output;
};

describe("libraryAgent", () => {
  it("lists matches briefly, each with its address and tags", async () => {
    const output = await run("search", { words: "returns" });
    expect(output).toContain("/s1/a [duty] Information at source");
    expect(output.length).toBeLessThan(400);
    expect(await run("search", { words: "none" })).toBe("No match. Try fewer or different words.");
  });

  it("reads a provision with what it cites and what cites it", async () => {
    const output = await run("read", { address: "/s1" });
    expect(output).toContain("/s1/a: Payors shall file.");
    expect(output).toContain("Cites: /us/usc/t26/s6042");
    expect(output).toContain(
      "Cited by 7, such as:\n/r1 [amends] Return of information\n  Section 1 is amended by striking $600.\n  It shall apply after 2025.",
    );
    expect(await run("read", { address: "/nowhere" })).toContain("Nothing at /nowhere");
  });

  it("cuts a long provision short and says how to see the rest", async () => {
    const long: Library = {
      ...library,
      get: async () => ({
        under: Array.from({ length: 60 }, (_, i) => passage(`/s1/${i}`, "word ".repeat(100))),
        citedBy: [],
        citedByTotal: 0,
      }),
    };
    const [, read] = libraryAgent(long).tools;
    const context = { sessionId: "s", signal: new AbortController().signal };
    const { output } = (await read?.execute({ address: "/s1" }, context)) ?? { output: "" };
    expect(output.length).toBeLessThan(13_000);
    expect(output).toContain("Read an address to see it: /s1/");
  });
});

describe("reading what cites a changed law", () => {
  it("says that an amount in what it cites has since been changed", async () => {
    const regulation = {
      ...passage("/r1", "File for $600 or more under section 6041."),
      cites: ["/us/usc/t26/s6041"],
    };
    const changed: Library = {
      ...library,
      get: async (id) =>
        id === "/r1"
          ? { passage: regulation, under: [], citedBy: [], citedByTotal: 0 }
          : {
              under: [],
              citedByTotal: 2,
              citedBy: [
                {
                  id: "/pl/a",
                  path: [],
                  tags: ["amends"],
                  text: "by striking “$600” and inserting “$2,000”",
                  applies: "shall apply after 2025.",
                },
                { id: "/pl/b", path: [], tags: ["amends"], text: "is amended by adding tips" },
              ],
            },
    };
    const [, read] = libraryAgent(changed).tools;
    const context = { sessionId: "s", signal: new AbortController().signal };
    const output = (await read?.execute({ address: "/r1" }, context))?.output;
    expect(output).toContain("Changed since, in what this cites:");
    expect(output).toContain("/us/usc/t26/s6041 by /pl/a: by striking “$600”");
    expect(output).toContain("It shall apply after 2025.");
    expect(output).not.toContain("/pl/b");
  });
});

describe("what a screen is given to draw", () => {
  const view = async (name: string, args: unknown) => {
    const tool = libraryAgent(library).tools.find((item) => item.name === name);
    const context = { sessionId: "s", signal: new AbortController().signal };
    return (await tool?.execute(args, context))?.view;
  };

  it("lists the matches by address and heading", async () => {
    expect(await view("search", { words: "returns" })).toEqual({
      kind: "matches",
      items: [{ address: "/s1/a", heading: "Information at source", tags: ["duty"] }],
    });
  });

  it("links a provision to what it cites and what changes it", async () => {
    expect(await view("read", { address: "/s1" })).toEqual({
      kind: "provision",
      address: "/s1",
      heading: "Information at source",
      excerpt: "Payors shall file.",
      cites: ["/us/usc/t26/s6042"],
      changedBy: [
        { address: "/r1", heading: "Return of information", applies: "shall apply after 2025." },
      ],
    });
  });
});
