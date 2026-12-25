import { describe, expect, it } from "vitest";
import { baseWidth, clampZoom, scrollFor, ZOOM_MAX } from "./zoom";

const box = { width: 400, height: 300 };
const page = { width: 1659, height: 2212 };

describe("zoom", () => {
  it("fits the whole page, or its width", () => {
    expect(baseWidth("page", box, page)).toBeCloseTo(225);
    expect(baseWidth("width", box, page)).toBe(400);
    expect(baseWidth("page", box, { width: 2000, height: 500 })).toBe(400);
  });
  it("goes out to the whole page and no further", () => {
    expect(clampZoom(0.1, 400, box, page)).toBeCloseTo(225 / 400);
    expect(clampZoom(0.1, 225, box, page)).toBe(1);
    expect(clampZoom(99, 400, box, page)).toBe(ZOOM_MAX);
  });
  it("keeps the word under the fingers in place", () => {
    expect(scrollFor(100, 50, 2)).toBe(250);
    expect(scrollFor(0, 50, 0.5)).toBe(0);
  });
});
