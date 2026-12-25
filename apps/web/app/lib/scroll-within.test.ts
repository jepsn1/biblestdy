import { describe, expect, it } from "vitest";
import { scrollTopFor } from "./scroll-within";

const box = { top: 100, height: 200, scrollTop: 50 };

describe("scrollTopFor", () => {
  it.each([
    ["in the middle", "center", { top: 400, height: 20 }, 260],
    ["taller than the box: its first line", "center", { top: 400, height: 300 }, 350],
    ["seen already: stays", "nearest", { top: 150, height: 20 }, 50],
    ["below: just in", "nearest", { top: 300, height: 20 }, 70],
    ["above: just in", "nearest", { top: 80, height: 20 }, 30],
  ] as const)("%s (%s)", (_, block, target, want) => {
    expect(scrollTopFor(box, target, block)).toBe(want);
  });
});
