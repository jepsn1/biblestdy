import { useEffect } from "react";
import { lazyModule, whenIdle } from "./lazy-module";

/**
 * Swipe back from the left edge, in the iPhone app only: Safari and Android
 * have the system's own. It does what the page's back control does, by pressing
 * it: whatever is marked `data-swipe-back` and calls `useSwipeBack` can be
 * swiped away. The gesture itself: swipe-back-page.ts, its own chunk.
 */
const page = lazyModule(() => import("./swipe-back-page"));

function inIosApp(): boolean {
  if (typeof window === "undefined") return false;
  return (window as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.() === "ios";
}

/** Every phone: a page opened from another slides in over it, and out again by
 * its back control. Early, for it keeps a picture of each page left behind. */
export function useSlidingPages() {
  useEffect(() => (inIosApp() || window.matchMedia("(max-width: 639.98px)").matches ? whenIdle(page.preload, 300) : undefined), []);
}

/** While the caller's back control is on screen. */
export function useSwipeBack(on = true) {
  useEffect(() => {
    if (!on || !inIosApp()) return;
    let stop: (() => void) | undefined;
    let gone = false;
    page.load().then(
      (m) => {
        if (!gone) stop = m.listen();
      },
      () => {}, // the button is there
    );
    return () => {
      gone = true;
      stop?.();
    };
  }, [on]);
}
