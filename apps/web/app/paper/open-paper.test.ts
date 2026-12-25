import { afterEach, describe, expect, it, vi } from "vitest";
import { setShellVersion } from "~/lib/shell-version";
import { canPhotograph, pollDelay } from "./open-paper";

describe("canPhotograph", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setShellVersion(null);
  });

  it("on the web", () => {
    vi.stubGlobal("window", {});
    expect(canPhotograph()).toBe(true);
  });
  it("in the app only in a build with the camera permission text", () => {
    vi.stubGlobal("window", { Capacitor: { isNativePlatform: () => true } });
    expect(canPhotograph()).toBe(false); // version not known yet
    setShellVersion("1.0.0");
    expect(canPhotograph()).toBe(false);
    setShellVersion("1.1.0");
    expect(canPhotograph()).toBe(true);
  });
});

describe("pollDelay", () => {
  it("asks often at first, then less, and starts over with the next reading", () => {
    const reading = [{ status: "reading" as const }];
    expect(pollDelay([{ status: "collecting" }], 0)).toBe(false);
    expect(pollDelay(reading, 1000)).toBe(1500);
    expect(pollDelay(reading, 20_999)).toBe(1500);
    expect(pollDelay(reading, 21_000)).toBe(4000);
    expect(pollDelay([{ status: "ready" }], 22_000)).toBe(false);
    expect(pollDelay(reading, 60_000)).toBe(1500);
  });
});
