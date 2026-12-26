import { describe, expect, it } from "vitest";
import { recall } from "./recall.ts";

describe("recall over the sections a question needs", () => {
  it("counts each needed section once, by the passages under it", () => {
    const found = ["/t/s1/a", "/t/s1/b", "/t/s9", "/t/s2"];
    expect(recall(found, ["/t/s1", "/t/s2"], 3)).toBe(0.5);
    expect(recall(found, ["/t/s1", "/t/s2"], 10)).toBe(1);
    expect(recall(found, ["/t/s12"], 10)).toBe(0);
  });
});
