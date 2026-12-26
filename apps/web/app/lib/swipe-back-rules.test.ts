import { describe, expect, it } from "vitest";
import { goesBack, heading, restMs } from "./swipe-back-rules";

describe("swipe back", () => {
  it("waits until the direction is clear, and leaves scrolling alone", () => {
    expect(heading(2, 1)).toBeNull();
    expect(heading(8, 2)).toBe("back");
    expect(heading(6, 6)).toBe("other");
    expect(heading(1, -20)).toBe("other");
    expect(heading(-9, 0)).toBe("other");
  });

  it("goes back past the middle or with a flick, not when pulled back again", () => {
    expect(goesBack(200, 390, 0)).toBe(true);
    expect(goesBack(150, 390, 0)).toBe(false);
    expect(goesBack(60, 390, 0.8)).toBe(true);
    expect(goesBack(10, 390, 0.8)).toBe(false);
    expect(goesBack(300, 390, -0.5)).toBe(false);
  });

  it("never takes long to finish", () => {
    expect(restMs(390, 0)).toBe(280);
    expect(restMs(10, 3)).toBe(120);
  });
});
