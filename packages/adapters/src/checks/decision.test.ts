import { describe, expect, it } from "vitest";
import { decisionChecker } from "./decision.ts";

const sure = (probability: number) => {
  const asked: string[] = [];
  const checker = decisionChecker({
    yes: async (input, questions) => {
      asked.push(input);
      return Object.fromEntries(Object.keys(questions).map((key) => [key, probability]));
    },
  });
  return { checker, asked };
};

describe("decisionChecker", () => {
  it("accepts support only when the model is fairly sure", async () => {
    const { checker, asked } = sure(0.6);
    expect(await checker.supports("It is $1.", ["Pay $1."])).toBe(false);
    expect(asked[0]).toContain("It is $1.");
    expect(asked[0]).toContain("Pay $1.");
    expect(await sure(0.9).checker.supports("It is $1.", ["Pay $1."])).toBe(true);
  });

  it("judges a statement as the answer to what was asked", async () => {
    const { checker, asked } = sure(0.9);
    await checker.supports("No.", ["File from $2,000."], "I paid $1,500. Must I file?");
    expect(asked[0]).toContain("I paid $1,500. Must I file?");
  });

  it("raises a possible replacement on an even chance, so that it is looked at", async () => {
    expect(await sure(0.6).checker.replaces("s", "a")).toBe(true);
    expect(await sure(0.3).checker.replaces("s", "a")).toBe(false);
  });
});
