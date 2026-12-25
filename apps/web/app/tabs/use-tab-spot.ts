import { useCallback, useMemo } from "react";
import { useLocation, useNavigationType } from "react-router";
import { signedInUser } from "~/lib/signed-in";
import { isTabPhone } from "./bar-state";
import { asksForPlace, spotAddress, tabMemory, type Spots } from "./tab-memory";
import type { Tab } from "./tabs";

/** This device's memory; written a moment after the last change, and when the
 * app is put away. */
export const memory = tabMemory(typeof localStorage === "undefined" ? null : localStorage, signedInUser);
let timer = 0;
export function saveSoon() {
  window.clearTimeout(timer);
  timer = window.setTimeout(memory.save, 400);
}
/** Log out, Delete account: nothing of it stays on the device. */
export function forgetTabs() {
  window.clearTimeout(timer);
  memory.clear();
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", memory.save);
  document.addEventListener("visibilitychange", () => document.hidden && memory.save());
}

/** Until the first page of a tab has been on screen, however it came there. */
let starting = true;
export function started() {
  starting = false;
}

/**
 * Coming back to a tab. `back` is the spot this page was left at, when it was
 * reached by its tab, by Back or by opening the app; null when a link led here
 * (a link opens where it points) or nothing is kept. It is read once per page:
 * use it as the page mounts or changes address. `save` keeps the spot, as often
 * as you like; `kept` is the one kept now, whatever led here. Phones
 * only: a wide page starts afresh, so `back` is null there.
 */
export function useTabSpot<T extends Tab>(tab: T): { back: Spots[T] | null; save: (spot: Spots[T]) => void; kept: () => Spots[T] | null } {
  const location = useLocation();
  const arrived = useNavigationType();
  const address = spotAddress(tab, location);
  const back = useMemo(() => {
    if (!isTabPhone()) return null;
    const byTab = (location.state as { tab?: true } | null)?.tab === true;
    if (!(byTab || arrived === "POP" || starting) || asksForPlace(location.search)) return null;
    return memory.recall(tab, address);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- how this address was reached, not what happens on it
  }, [tab, address]);
  const save = useCallback(
    (spot: Spots[T]) => {
      memory.remember(tab, address, spot);
      saveSoon();
    },
    [tab, address],
  );
  const kept = useCallback(() => memory.recall(tab, address), [tab, address]);
  return { back, save, kept };
}
