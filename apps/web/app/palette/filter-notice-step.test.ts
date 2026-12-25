import { describe, expect, it } from "vitest";
import { noticeStep } from "./filter-notice-step";

describe("the line that says a colour filter is on", () => {
  it("shows when the line is free", () => {
    expect(noticeStep({ on: true, shown: null, mine: null, last: null, closed: false })).toBe("post");
    expect(noticeStep({ on: false, shown: null, mine: null, last: null, closed: false })).toBe("wait");
  });

  it("gives way to another message, and comes back after it", () => {
    expect(noticeStep({ on: true, shown: 7, mine: 3, last: 3, closed: false })).toBe("wait");
    expect(noticeStep({ on: true, shown: null, mine: 3, last: 7, closed: false })).toBe("post");
  });

  it("stays away once closed", () => {
    expect(noticeStep({ on: true, shown: null, mine: 3, last: 3, closed: false })).toBe("closed");
    expect(noticeStep({ on: true, shown: null, mine: 3, last: 3, closed: true })).toBe("wait");
    // …also after another message came and went
    expect(noticeStep({ on: true, shown: 7, mine: 3, last: 3, closed: true })).toBe("wait");
    expect(noticeStep({ on: true, shown: null, mine: 3, last: 7, closed: true })).toBe("wait");
  });
});
