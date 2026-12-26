import { signedInUser } from "~/lib/signed-in";
import { isAbout, tabOf, type Tab } from "./tabs";

/**
 * Back and the tabs: going from Read to another tab adds one entry, every
 * further switch takes its place, so Back from any other tab is Read, and going
 * to Read is going back to it. `trail` is what stands in the browser's history,
 * by the router's own index (`history.state.idx`): only what lies below the
 * current entry is ever asked for, and that is always known.
 */
export interface Move {
  /** Entries to step back first. */
  back: number;
  /** …and then: the new page after it, in its place, or it is already there. */
  then: "push" | "replace" | "stay";
  /** No Read below (opened on another tab): the current entry becomes it. */
  putRead?: true;
}

const pathOf = (href: string) => href.split("?")[0]!;

export function planSwitch(trail: readonly (string | null)[], idx: number, to: Tab, readHref: string, signedIn = true): Move {
  const at = (i: number) => tabOf(pathOf(trail[i] ?? ""));
  // Signed out Read and Search lead to sign-in: nothing of theirs is put under
  // the page, so Back from there is this page. Notes and Settings: one entry each
  if (!signedIn) return at(idx - 1) === to && (to === "notes" || to === "settings") ? { back: 1, then: "stay" } : { back: 0, then: "push" };
  // Pressed while another tab was still loading: stay on this one's entry
  if (at(idx) === "read") return { back: 0, then: to === "read" ? "replace" : "push" };
  let read = idx - 1;
  while (read >= 0 && at(read) !== "read") read--;
  if (to === "read") {
    if (read < 0) return { back: 0, then: "replace" };
    return { back: idx - read, then: pathOf(trail[read]!) === pathOf(readHref) ? "stay" : "replace" };
  }
  if (read < 0) return { back: 0, then: "push", putRead: true };
  return { back: idx - read - 1, then: "replace" };
}

/** Up to the tab's first page: back to it when it lies right below. */
export function planUp(trail: readonly (string | null)[], idx: number, root: string): Move {
  let i = idx - 1;
  while (i >= 0 && trail[i] !== root && trail[i] && tabOf(pathOf(trail[i]!)) === tabOf(root)) i--;
  return i >= 0 && trail[i] === root ? { back: idx - i, then: "stay" } : { back: 0, then: "replace" };
}

const KEY = "tabTrail";
let trail: (string | null)[] | null = null;
const index = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;

/** Survives a reload, as the browser's history does. */
function known(): (string | null)[] {
  if (trail) return trail;
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    trail = Array.isArray(stored) ? stored : [];
  } catch {
    trail = [];
  }
  return trail;
}

/** The page now on screen, at its place in the history. */
export function markTrail(href: string) {
  const at = known();
  const i = index();
  for (let k = at.length; k < i; k++) at[k] = null;
  at[i] = href;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(at));
  } catch {
    // Blocked: until the next reload
  }
}

/** The tab the page on screen lies in; privacy and copyright: only over Settings. */
export function placeOf(pathname: string): Tab | null {
  let i = index();
  if (isAbout(pathname)) while (isAbout(known()[--i] ?? ""));
  return i < index() && tabOf(pathOf(known()[i] ?? "")) !== "settings" ? null : tabOf(pathname);
}

/* Who hears of a step in the history before the router does, and may keep it
   from it (stopImmediatePropagation). One listener, put up before the router's:
   on the window Chrome asks them in that order, captured or not. */
const hearers: ((e: PopStateEvent) => void)[] = [];
if (typeof window !== "undefined")
  window.addEventListener("popstate", (e) => hearers.slice().forEach((hear) => e.cancelBubble || hear(e)), true);
export const hearPops = (hear: (typeof hearers)[number]) => void hearers.push(hear);

type Go = { (to: string, options: { replace: boolean; state: unknown }): unknown; (delta: number): unknown };

/** Carries out a move with the router's `navigate`. A step back that only makes
 * room is kept from the router, so the page in between never shows. */
function run(move: Move, to: string, readHref: string, navigate: Go) {
  if (move.then === "stay") return void navigate(-move.back);
  if (move.putRead) {
    window.history.replaceState(window.history.state, "", readHref);
    markTrail(readHref);
  }
  const go = () => void navigate(to, { replace: move.then === "replace", state: { tab: true } });
  if (!move.back) return go();
  let done = false;
  const arrived = (e?: Event) => {
    if (done) return;
    done = true;
    e?.stopImmediatePropagation();
    hearers.splice(hearers.indexOf(arrived), 1);
    window.clearTimeout(late);
    go();
  };
  hearPops(arrived);
  const late = window.setTimeout(arrived, 500); // never answered: go on from here
  window.history.go(-move.back);
}

/** What must be out of the way first (back-closes.ts, once it is loaded). */
let before = (go: () => void) => go();
export function beforeSwitch(first: typeof before) {
  before = first;
}

export function switchTab(to: Tab, href: string, readHref: string, navigate: Go) {
  before(() => run(planSwitch(known(), index(), to, readHref, signedInUser() !== null), href, readHref, navigate));
}

export function goUp(root: string, navigate: Go) {
  before(() => run(planUp(known(), index(), root), root, root, navigate));
}
