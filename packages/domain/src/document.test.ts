import { describe, expect, it } from "vitest";
import { lostText, type Part, textOf } from "./document.ts";

const tree: Part = {
  kind: "section",
  label: "§ 1.",
  heading: "Scope",
  body: ["Intro.", { kind: "paragraph", label: "(a)", body: ["First."] }, "Outro."],
};

describe("textOf", () => {
  it("returns label, heading and body in reading order", () => {
    expect(textOf(tree)).toBe("§ 1. Scope Intro. (a) First. Outro.");
  });
});

describe("lostText", () => {
  it("is empty when only spacing differs", () => {
    expect(lostText(tree, "§1.Scope\nIntro. (a)  First.Outro.")).toBeUndefined();
  });

  it("shows where the tree and the source part ways", () => {
    expect(lostText(tree, "§ 1. Scope Intro. (a) First. Extra words. Outro.")).toEqual({
      at: 23,
      source: "Extrawords.Outro.",
      tree: "Outro.",
    });
  });
});
