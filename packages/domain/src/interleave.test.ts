import { expect, it } from "vitest";
import { interleave } from "./interleave.ts";

it("takes from each list in turn, once each", () => {
  expect(
    interleave(
      [
        ["a", "b", "c"],
        ["b", "d"],
      ],
      (x) => x,
    ),
  ).toEqual(["a", "b", "d", "c"]);
});
