import { useEffect, useRef } from "react";
import { useNavigation } from "react-router";
import { beforeSwitch } from "../tabs/tab-history";

/**
 * A phone's Back (Android's button, the edge swipe) closes what is on top
 * and stays on the page. While anything is open one marked history entry
 * lies over the page's own; Back takes it away, and the topmost is asked to
 * close. It may refuse (a question before something is lost): the entry is
 * put back then, as it is while others are still open below. The router never
 * hears of any of it: to it both entries are the same page.
 */
export interface BackHistory {
  /** Our entry is the current one. */
  marked(): boolean;
  /** Adds our entry over the current one. */
  mark(): void;
  /** The current entry is the one ours lay over. */
  under(): boolean;
  back(): void;
  /** The router is on its way to another page. */
  busy(): boolean;
  wait(run: () => void, ms: number): void;
}

/** Closed another way, our entry stays this long: a row that closes its drawer
 * and opens a page gives it to that page. */
const SETTLE_MS = 300;
/** A step back that is never answered. */
const LOST_MS = 500;

export function backCloses(history: BackHistory) {
  let open: { onBack: () => void }[] = [];
  /** Our entry lies on top, as far as we have heard. */
  let covering = history.marked();
  /** We went back ourselves, and haven't heard of it yet. */
  let unwinding = false;
  let waiting: (() => void)[] = [];

  const cover = () => {
    if (!open.length || unwinding) return;
    if (!history.marked()) history.mark();
    covering = true;
  };
  const unwound = () => {
    unwinding = covering = false;
    const next = waiting;
    waiting = [];
    next.forEach((run) => run());
    cover(); // opened meanwhile
  };
  const unwind = () => {
    if (unwinding) return;
    if (!covering || !history.marked()) return unwound();
    unwinding = true;
    history.back();
    history.wait(() => unwinding && unwound(), LOST_MS);
  };
  const settle = () =>
    history.wait(() => {
      if (open.length || !covering) return;
      if (history.busy()) settle();
      else unwind();
    }, SETTLE_MS);
  if (covering) settle(); // reloaded with something open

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
        settle();
      };
    },
    /** The browser went to another entry. True = ours alone to know. */
    popped(): boolean {
      if (!covering || history.marked() || !history.under()) {
        covering = history.marked();
        if (covering && !open.length) settle(); // forward, onto one of ours
        return false;
      }
      if (unwinding) {
        unwound();
        return true;
      }
      covering = false;
      const top = open.at(-1);
      if (top) {
        top.onBack();
        history.wait(cover, 0);
      } else history.back(); // closed a moment ago: this Back is the page's
      return true;
    },
    /** Another page took our entry's place. */
    replaced() {
      covering = unwinding = false;
      history.wait(cover, SETTLE_MS); // a note that stays open
    },
    /** Everything open gives way to another page, which `go` opens. */
    leave(go: () => void) {
      open = [];
      if (!covering && !unwinding) return go();
      waiting.push(go);
      unwind();
    },
  };
}

type State = { overlay?: true; idx?: number; key?: string } | null;
let ours: ReturnType<typeof backCloses> | null = null;
let busy = false;

function theOne() {
  if (ours) return ours;
  const h = window.history;
  const push = h.pushState.bind(h);
  const replace = h.replaceState.bind(h);
  const state = () => h.state as State;
  const marked = () => state()?.overlay === true;
  const nameOf = (s: State) => `${s?.idx}:${s?.key}`;
  /** The entry ours lies over (or did), and what its page has since become:
   * its address may change while something is open. */
  let below = nameOf(state());
  const now = new Map<string, { state: State; url: string }>();
  const note = () => {
    const { overlay: _, ...rest } = state() ?? {};
    now.set(below, { state: rest, url: window.location.href });
  };

  ours = backCloses({
    marked,
    mark() {
      below = nameOf(state());
      push({ ...state(), overlay: true }, "");
    },
    under: () => nameOf(state()) === below,
    back: () => h.back(),
    busy: () => busy,
    wait: (run, ms) => window.setTimeout(run, ms),
  });
  h.pushState = (s: State, title, url) => {
    if (!marked() || s?.overlay) return push(s, title, url);
    replace(s, title, url);
    ours!.replaced();
  };
  h.replaceState = (s: State, title, url) => {
    if (!marked() || s?.overlay) return replace(s, title, url);
    replace({ ...s, overlay: true }, title, url);
    note();
  };
  // Before the router: it reads the address of the entry it lands on
  window.addEventListener(
    "popstate",
    (e) => {
      const name = nameOf(state());
      const became = marked() ? undefined : now.get(name);
      if (became) {
        now.delete(name);
        if (name === below) below = nameOf(became.state);
        replace(became.state, "", became.url);
      }
      if (ours!.popped()) e.stopImmediatePropagation();
    },
    true,
  );
  beforeSwitch(ours.leave);
  return ours;
}

/** Below 640 wide, as the tabs. */
const phoneNow = () => typeof window !== "undefined" && window.matchMedia("(max-width: 639.98px)").matches;

/** Back closes this while `open` (phones: pass `open && mobile`). */
export function useBackCloses(open: boolean, onBack: () => void) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  const moving = useNavigation().state !== "idle";
  useEffect(() => {
    busy = moving;
    return () => void (busy = false);
  }, [moving]);
  useEffect(() => {
    const one = theOne();
    return open ? one.add(() => latest.current()) : undefined;
  }, [open]);
}

type Change = { onOpenChange?: (open: false, details: never) => void };
/** The same for every drawer and dialog, on a phone: told as a press on its ×. */
export function useBackClosesPhone(open: boolean | undefined, props: Change) {
  useBackCloses(!!open && phoneNow(), () => {
    const details = { reason: "close-press", event: new Event("popstate"), cancel() {}, allowPropagation() {}, isCanceled: false, isPropagationAllowed: false, trigger: undefined };
    props.onOpenChange?.(false, details as never);
  });
}

/** Before going to another page from something open: everything closes, and
 * `go` opens the page over the one it was opened on. */
export function leaveOpen(go: () => void) {
  if (ours) ours.leave(go);
  else go();
}
