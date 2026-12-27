import type { ScanRequest } from "@biblestdy/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "~/lib/query";
import { FRESH_MS, OFTEN_FOR_MS, OFTEN_MS, scanWatch, SELDOM_MS, type ScanWatch } from "./use-waiting-scan";
import { checkScanRequests, onWaitingScan, openPhoneScan } from "./waiting-scan";

describe("finding a computer's request", () => {
  let list: ScanRequest[];
  let shown: string[];
  let asked: number;
  let occupied: boolean;
  let watch: ScanWatch;
  let fail: Error | null;
  const request = (id = "a", ago = 0) => ({ id, askedAt: new Date(Date.now() - ago).toISOString() }) as ScanRequest;
  const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  beforeEach(() => {
    vi.useFakeTimers();
    list = [];
    shown = [];
    asked = 0;
    occupied = false;
    fail = null;
    watch = scanWatch({
      requests: async () => {
        asked++;
        if (fail) throw fail;
        return list;
      },
      visible: () => true,
      occupied: () => occupied,
      onView: (r) => shown.push(`view ${r.id}`),
      onLine: (r) => shown.push(`line ${r.id}`),
      onNone: () => shown.push("none"),
    });
  });
  afterEach(() => {
    watch.stop();
    vi.useRealTimers();
  });

  it("just asked for and the phone picked up: the view opens by itself", async () => {
    list = [request("a", FRESH_MS - 1000)];
    watch.forward();
    await tick();
    expect(shown).toEqual(["view a"]);
  });

  it("older than two minutes: one line", async () => {
    list = [request("a", FRESH_MS + 1000)];
    watch.forward();
    await tick(OFTEN_MS * 2);
    expect(shown).toEqual(["line a"]);
  });

  it("asked for while the phone is in use: a line, never over what is being read", async () => {
    watch.forward();
    await tick();
    list = [request()];
    await tick(OFTEN_MS);
    expect(shown).toEqual(["none", "line a"]);
    // Put away and picked up again, soon enough
    watch.forward();
    await tick();
    expect(shown.at(-1)).toBe("view a");
  });

  it("the camera or another sheet is open: a line", async () => {
    occupied = true;
    list = [request()];
    watch.forward();
    await tick();
    expect(shown).toEqual(["line a"]);
  });

  it("once each time the computer asks", async () => {
    list = [request()];
    watch.forward();
    await tick();
    watch.forward();
    await tick(OFTEN_MS * 3);
    expect(shown).toEqual(["view a"]);
    list = [request()];
    watch.forward();
    await tick();
    expect(shown).toEqual(["view a", "view a"]);
  });

  it("closed after a tapped notification: not shown again", async () => {
    list = [request()];
    watch.seen(list[0]!);
    watch.forward();
    await tick();
    expect(shown).toEqual([]);
  });

  it("no network at the start: the next answer still opens it", async () => {
    fail = new TypeError("fetch failed");
    list = [request()];
    watch.forward();
    await tick();
    fail = null;
    await tick(OFTEN_MS);
    expect(shown).toEqual(["view a"]);
  });

  it("often for two minutes, then only on a touch, once a minute", async () => {
    watch.forward();
    await tick(OFTEN_FOR_MS + OFTEN_MS);
    const often = asked;
    expect(often).toBe(1 + OFTEN_FOR_MS / OFTEN_MS);
    await tick(SELDOM_MS);
    expect(asked).toBe(often);
    watch.touched();
    watch.touched();
    await tick();
    watch.touched();
    await tick();
    expect(asked).toBe(often + 1);
  });

  it("an older server that knows nothing of it is asked once", async () => {
    fail = new ApiError(404, null, "gone");
    watch.forward();
    await tick(OFTEN_FOR_MS);
    expect(asked).toBe(1);
  });
});

describe("waiting-scan", () => {
  it("keeps a tapped notification until the host is there", () => {
    const calls: string[] = [];
    const host = { open: (id: string) => calls.push(`open ${id}`), check: () => calls.push("check") };
    openPhoneScan("r1");
    checkScanRequests();
    const leave = onWaitingScan(host);
    expect(calls).toEqual(["open r1"]);
    checkScanRequests();
    leave();
    openPhoneScan("r2");
    onWaitingScan(host)();
    expect(calls).toEqual(["open r1", "check", "open r2"]);
  });
});
