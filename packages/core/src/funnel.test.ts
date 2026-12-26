import type { Decider } from "@lecit/ports";
import { describe, expect, it } from "vitest";
import { funnel } from "./funnel.ts";

const sections = [
  { id: "/s1", path: ["Income taxes", "Deductions", "§ 1. Moving expenses"] },
  { id: "/s2", path: ["Income taxes", "Credits", "§ 2. Child credit"] },
  { id: "/s3", path: ["Procedure", "Information returns", "§ 3. Payments to others"] },
  { id: "/s4", path: ["Procedure", "Information returns", "§ 4. Payments of dividends"] },
  { id: "/s5", path: ["Excise", "§ 5. Tobacco"] },
];

// Says yes to the headings holding one of these words, the earlier the word the surer.
const likes = (...words: string[]) => {
  const asked: string[][] = [];
  const decider: Decider = {
    async yes(input, questions) {
      const lines = input.split("\n").filter((line) => line.startsWith("[h"));
      asked.push(lines);
      return Object.fromEntries(
        Object.keys(questions).map((key) => {
          const line = lines.find((item) => item.startsWith(`[${key}]`)) ?? "";
          const heading = line.split(" > ").at(-1) ?? "";
          const at = words.findIndex((word) => heading.includes(word));
          return [key, at < 0 ? 0.1 : 0.9 - at / 10];
        }),
      );
    },
  };
  return { decider, asked };
};

describe("funnel", () => {
  it("narrows level by level down to sections", async () => {
    const { decider, asked } = likes("Procedure", "Information", "to others");
    const found = await funnel("who must I tell", sections, decider, { keep: 1 });
    expect(found).toEqual(["/s3"]);
    expect(asked).toHaveLength(3);
    expect(asked[1]?.join()).toContain("Information returns");
    expect(asked[1]?.join()).not.toContain("Credits");
  });

  it("keeps more than one branch, so one wrong turn does not hide the law", async () => {
    const { decider } = likes(
      "Income",
      "Procedure",
      "Information",
      "Credits",
      "to others",
      "Child",
    );
    const found = await funnel("q", sections, decider, { keep: 2 });
    expect(found).toEqual(["/s3", "/s2"]);
  });

  it("carries a section reached early past the deeper levels", async () => {
    const { decider } = likes("Excise", "Tobacco");
    expect(await funnel("q", sections, decider, { keep: 1 })).toEqual(["/s5"]);
  });
});
