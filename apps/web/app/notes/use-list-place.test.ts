import { describe, expect, it } from "vitest";
import { reaches } from "./use-list-place";

describe("coming back to a place in the list", () => {
  it("waits while the list is still too short", () => {
    expect(reaches(700, 900, 800)).toBe(false);
    expect(reaches(700, 1500, 800)).toBe(true);
  });
  it("the top is always there; a half pixel is no reason to wait", () => {
    expect(reaches(0, 800, 800)).toBe(true);
    expect(reaches(700.4, 1500, 800)).toBe(true);
  });
});
