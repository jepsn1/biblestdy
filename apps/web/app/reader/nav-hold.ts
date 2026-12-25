import { useLayoutEffect, useSyncExternalStore } from "react";

/*
 * What is open from the reader's controls (a chooser, the settings, a question
 * they ask), counted. While anything is, a window that crosses 640 keeps the
 * controls it has (reader-nav.tsx): swapped, they would take it down with them.
 */
let open = 0;
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
function count(by: 1 | -1) {
  open += by;
  listeners.forEach((l) => l());
}

export function useHoldNav(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return;
    count(1);
    return () => count(-1);
  }, [active]);
}

export function useNavHeld(): boolean {
  return useSyncExternalStore(subscribe, () => open > 0, () => false);
}
