import { describe, expect, it } from "vitest";
import { refsHeight } from "./refs-height";

describe("refsHeight", () => {
  it("hugs its list, up to 40% of the room", () => {
    expect(refsHeight({ natural: 120, room: 700, besidePhoto: false, open: false })).toBe(120);
    expect(refsHeight({ natural: 900, room: 700, besidePhoto: false, open: false })).toBe(280);
  });
  it("is one row beside the photo until opened, then the list and the topics too", () => {
    expect(refsHeight({ natural: 120, room: 700, besidePhoto: true, open: false })).toBe(48);
    expect(refsHeight({ natural: 120, room: 700, besidePhoto: true, open: true })).toBe(224);
  });
  it("waits until the list is measured", () => {
    expect(refsHeight({ natural: 0, room: 700, besidePhoto: false, open: false })).toBe(0);
    expect(refsHeight({ natural: 0, room: 700, besidePhoto: true, open: false })).toBe(48);
  });
});
