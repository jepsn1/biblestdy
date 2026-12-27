import type { ScanRequest } from "@biblestdy/shared";
import { useEffect, useRef } from "react";
import { problemOf } from "./paper-api";
import { phoneScanApi } from "./phone-scan-api";
import { onWaitingScan } from "./waiting-scan";

/**
 * Finds out that a computer waits for pages: a notification can be lost, or
 * never allowed. Asks when the app starts and each time it is brought
 * forward, then often for a little while, then only when it is touched.
 */
/** Asked for this recently, someone who picks up the phone came to scan. */
export const FRESH_MS = 2 * 60_000;
export const OFTEN_MS = 10_000;
export const OFTEN_FOR_MS = 2 * 60_000;
export const SELDOM_MS = 60_000;

export interface ScanWatchDeps {
  requests(): Promise<ScanRequest[]>;
  visible(): boolean;
  /** The view opens by itself. */
  onView(request: ScanRequest): void;
  /** One quiet line: the person is in the middle of something. */
  onLine(request: ScanRequest): void;
  /** Nobody waits (any more). */
  onNone(): void;
  /** Something else has the screen: never open over it. */
  occupied(): boolean;
}

export interface ScanWatch {
  /** The app started, or was brought forward. */
  forward(): void;
  /** The screen was touched. */
  touched(): void;
  /** Asks now. */
  check(): void;
  /** Its view was open: not again until the computer asks again. */
  seen(request: Pick<ScanRequest, "id" | "askedAt">): void;
  stop(): void;
}

export function scanWatch(deps: ScanWatchDeps): ScanWatch {
  /** Each time a computer asked, and how that was shown here. */
  const told = new Map<string, "line" | "view">();
  const nameOf = (r: Pick<ScanRequest, "id" | "askedAt">) => `${r.id} ${r.askedAt}`;
  /** Just picked up, and not answered yet. */
  let arriving = false;
  let since = 0;
  let last = -Infinity;
  let asking = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function check() {
    if (asking || stopped) return;
    asking = true;
    last = Date.now();
    try {
      const [request] = await deps.requests();
      if (stopped) return;
      const picked = arriving;
      arriving = false;
      if (!request) return deps.onNone();
      const name = nameOf(request);
      const before = told.get(name);
      if (before === "view") return;
      if (picked && !deps.occupied() && Date.now() - Date.parse(request.askedAt) <= FRESH_MS) {
        told.set(name, "view");
        deps.onView(request);
      } else if (!before) {
        told.set(name, "line");
        deps.onLine(request);
      }
    } catch (e) {
      if (problemOf(e) === "gone") stop(); // an API without it
    } finally {
      asking = false;
    }
  }
  function next() {
    clearTimeout(timer);
    if (stopped || Date.now() - since >= OFTEN_FOR_MS) return;
    timer = setTimeout(() => {
      if (deps.visible()) void check();
      next();
    }, OFTEN_MS);
  }
  function stop() {
    stopped = true;
    clearTimeout(timer);
  }
  return {
    forward() {
      arriving = true;
      since = Date.now();
      void check();
      next();
    },
    touched() {
      if (Date.now() - since >= OFTEN_FOR_MS && Date.now() - last >= SELDOM_MS) void check();
    },
    check: () => void check(),
    seen: (r) => void told.set(nameOf(r), "view"),
    stop,
  };
}

/** Watches while mounted. `onOpen`: a notification was tapped. What it returns
 * is told of a view that closed. */
export function useWaitingScan(on: Omit<ScanWatchDeps, "requests" | "visible"> & { onOpen(requestId: string): void }) {
  const latest = useRef(on);
  const watching = useRef<ScanWatch | null>(null);
  useEffect(() => {
    latest.current = on;
  });
  useEffect(() => {
    const visible = () => document.visibilityState === "visible";
    const watch = scanWatch({
      requests: phoneScanApi.requests,
      visible,
      onView: (r) => latest.current.onView(r),
      onLine: (r) => latest.current.onLine(r),
      onNone: () => latest.current.onNone(),
      occupied: () => latest.current.occupied(),
    });
    watching.current = watch;
    const leave = onWaitingScan({ open: (id) => latest.current.onOpen(id), check: watch.check });
    const onVisible = () => visible() && watch.forward();
    const onTouch = () => watch.touched();
    if (visible()) watch.forward();
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("pointerdown", onTouch, { capture: true, passive: true });
    return () => {
      leave();
      watch.stop();
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("pointerdown", onTouch, { capture: true });
    };
  }, []);
  return watching;
}
