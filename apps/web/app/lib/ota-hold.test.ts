import { describe, expect, it } from "vitest";
import { holdUpdates, updatesHeld } from "./ota-hold";

describe("holdUpdates", () => {
  it("holds until every hold is released, each counted once", () => {
    expect(updatesHeld()).toBe(false);
    const a = holdUpdates();
    const b = holdUpdates();
    a();
    a();
    expect(updatesHeld()).toBe(true);
    b();
    expect(updatesHeld()).toBe(false);
  });
});
