import { afterEach, describe, expect, it, vi } from "vitest";
import { ASK_MS, askReader, takeAsk } from "./reader-ask";

afterEach(() => vi.useRealTimers());

describe("what the Search page asks of Read", () => {
  it("is taken once, the newest", () => {
    const [a, b] = [vi.fn(), vi.fn()];
    askReader(a);
    askReader(b);
    expect(takeAsk()).toBe(b);
    expect(takeAsk()).toBeNull();
  });

  it("is forgotten when the chapter took too long", () => {
    vi.useFakeTimers();
    askReader(vi.fn());
    vi.advanceTimersByTime(ASK_MS);
    expect(takeAsk()).toBeNull();
  });
});
