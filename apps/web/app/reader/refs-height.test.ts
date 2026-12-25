import { describe, expect, it } from "vitest";
import { refsHeight } from "./refs-height";

describe("refsHeight", () => {
  it("hugs its list, up to 40% of the room", () => {
    expect(refsHeight({ natural: 120, room: 700, folds: false, open: false })).toBe(120);
    expect(refsHeight({ natural: 900, room: 700, folds: false, open: false })).toBe(280);
  });
  it("folded is one row until opened, then the list and the topics too", () => {
    expect(refsHeight({ natural: 120, room: 700, folds: true, open: false })).toBe(48);
    expect(refsHeight({ natural: 120, room: 700, folds: true, open: true })).toBe(224);
  });
  it("is as high as its row is with large text", () => {
    expect(refsHeight({ natural: 300, room: 420, folds: true, open: false, row: 88 })).toBe(88);
    expect(refsHeight({ natural: 60, room: 700, folds: true, open: true, row: 88 })).toBe(204);
  });
  it("waits until the list is measured", () => {
    expect(refsHeight({ natural: 0, room: 700, folds: false, open: false })).toBe(0);
    expect(refsHeight({ natural: 0, room: 700, folds: true, open: false })).toBe(48);
  });
});
