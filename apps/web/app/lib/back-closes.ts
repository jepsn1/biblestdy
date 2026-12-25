import { useEffect, useRef } from "react";

/**
 * A phone's Back (Android's button, the edge swipe) closes what is on top
 * and stays on the page. While anything is open one marked history entry
 * lies over the page's own; Back takes it away, and the topmost is asked to
 * close. It may refuse (a question before something is lost): the entry is
 * put back then, as it is while others are still open below.
 */
export interface BackHistory {
  /** Our entry is the current one. */
  marked(): boolean;
  /** Adds our entry over the current one. */
  mark(): void;
  /** The current entry is an ordinary one again. */
  unmark(): void;
  back(): void;
  /** After what is happening now (a close, and what opens in its place). */
  later(run: () => void): void;
}

export function backCloses(history: BackHistory) {
  let open: { onBack: () => void }[] = [];
  /** We went back ourselves, and haven't heard of it yet. */
  let unwinding = false;

  const cover = () => {
    if (open.length && !unwinding && !history.marked()) history.mark();
  };
  return {
    /** Something opened; returns what to call when it is closed. */
    add(onBack: () => void): () => void {
      const mine = { onBack };
      open.push(mine);
      cover();
      return () => {
        const at = open.indexOf(mine);
        if (at < 0) return;
        open.splice(at, 1);
        history.later(() => {
          if (open.length || unwinding || !history.marked()) return;
          unwinding = true;
          history.back();
        });
      };
    },
    popped() {
      if (unwinding) {
        unwinding = false;
        cover(); // opened meanwhile
        return;
      }
      if (history.marked()) {
        // Left behind by a link followed from under something open
        if (!open.length) history.back();
        return;
      }
      open.at(-1)?.onBack();
      history.later(cover);
    },
    /** Everything open gives way to another page. True = that page takes our
     * entry's place (replace), so Back from it is one press. */
    leave(): boolean {
      open = [];
      const replace = history.marked();
      if (replace) history.unmark();
      return replace;
    },
  };
}

type State = { overlay?: true } | null;
const state = () => window.history.state as State;

let ours: ReturnType<typeof backCloses> | null = null;
function theOne() {
  if (ours) return ours;
  // The router's own state stays in the entry: to it, this is the same place
  ours = backCloses({
    marked: () => state()?.overlay === true,
    mark: () => window.history.pushState({ ...state(), overlay: true }, ""),
    unmark: () => {
      const { overlay: _, ...rest } = state() ?? {};
      window.history.replaceState(rest, "");
    },
    back: () => window.history.back(),
    later: (run) => window.setTimeout(run, 0),
  });
  window.addEventListener("popstate", ours.popped);
  return ours;
}

/** Back closes this while `open` (phones: pass `open && mobile`). */
export function useBackCloses(open: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => (open ? theOne().add(() => latest.current()) : undefined), [open]);
}

/** Before going to another page from something open: pass the answer on as
 * the navigation's `replace`. */
export function leaveOpen(): boolean {
  return ours?.leave() ?? false;
}
