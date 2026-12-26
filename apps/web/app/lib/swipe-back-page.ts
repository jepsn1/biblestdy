/**
 * The swipe itself (lib/swipe-back.ts says where). The page follows the finger;
 * under it lies the one it goes back to, as it looked when it was left. Let go
 * past the middle, or with a flick, and the back control is pressed.
 *
 * The same two layers show what a tap does, on every phone: a page opened from
 * another slides in over it, and its back control slides it out again.
 */
import { goesBack, heading, restMs } from "./swipe-back-rules";

/** A touch this near the left edge may become a swipe. */
const EDGE = 32;
/** Held longer than this first, it is a press on the text (the caret's loupe). */
const HELD_MS = 400;
/** How far the page underneath starts to the left, of the screen's width. */
const PARALLAX = 0.25;
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const KEPT = 4;
/** A page sliding in or out after a tap. */
const SLIDE_MS = 320;

// ---- Pages as they were left ----

interface Picture {
  href: string;
  /** Its place in the history, by the router's index. */
  idx: number;
  page: HTMLElement;
  /** The tabs, where they stood. */
  row: HTMLElement[];
  scrolls: number[];
  bars: { top: string; bottom: string };
}
const pictures: Picture[] = [];
const SCROLLS = '[data-slot="scroll-area-viewport"]';
const hrefNow = () => window.location.pathname + window.location.search;
const idxNow = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;
const shown = (el: Element) => el.getClientRects().length > 0;

/** The page's outermost element, a child of <body>. */
function pageOf(el: Element | null): HTMLElement | null {
  let at = el;
  while (at && at.parentElement !== document.body) at = at.parentElement;
  return at instanceof HTMLElement ? at : null;
}

function take(): Picture | undefined {
  const page = pageOf(document.querySelector("main"));
  if (!page) return;
  const root = getComputedStyle(document.documentElement);
  const picture: Picture = {
    href: hrefNow(),
    idx: idxNow(),
    page: page.cloneNode(true) as HTMLElement,
    row: [...document.querySelectorAll(".tab-fade, .tab-row")].filter(shown).map((el) => el.cloneNode(true) as HTMLElement),
    scrolls: [...page.querySelectorAll(SCROLLS)].map((el) => el.scrollTop),
    bars: { top: root.getPropertyValue("--bar-top"), bottom: root.getPropertyValue("--bar-bottom") },
  };
  const old = pictures.findIndex((p) => p.href === picture.href);
  if (old >= 0) pictures.splice(old, 1);
  pictures.push(picture);
  if (pictures.length > KEPT) pictures.shift();
  return picture;
}

let swiping = false;
/** The router changes the address before it draws: the old page still stands. */
function leaving(url: string | URL | null | undefined, deeper: boolean): Picture | undefined {
  if (!url) return;
  const to = new URL(url, window.location.href);
  // Signed out: nothing of that reader's may show again
  if (to.pathname === "/signin") {
    pictures.length = 0;
    return;
  }
  if (!deeper || swiping || to.pathname + to.search === hrefNow()) return;
  try {
    return take();
  } catch (e) {
    console.error("[swipe back]", e); // plain ground under the page, then
  }
}
const { pushState, replaceState } = window.history;
window.history.pushState = function (state, title, url) {
  const picture = leaving(url, true);
  const before = controlIn(document.body);
  pushState.call(this, state, title, url);
  opening = null;
  // Another tab's page doesn't lie on this one (tabs/tab-history.ts)
  const tab = (state as { usr?: { tab?: true } | null } | null)?.usr?.tab;
  if (picture && !tab) void slideIn(picture, before);
};
window.history.replaceState = function (state, title, url) {
  leaving(url, false);
  return replaceState.call(this, state, title, url);
};

/** The layer under the page: its picture, or the plain ground. */
function under(picture: Picture | undefined, withTabs: boolean): HTMLElement {
  const layer = document.createElement("div");
  layer.className = "swipe-under";
  layer.inert = true;
  layer.setAttribute("aria-hidden", "true");
  const shade = document.createElement("div");
  shade.className = "swipe-shade";
  layer.append(shade);
  if (!picture) return layer;
  layer.style.setProperty("--bar-top", picture.bars.top);
  layer.style.setProperty("--bar-bottom", picture.bars.bottom);
  layer.prepend(picture.page.cloneNode(true), ...(withTabs ? picture.row.map((el) => el.cloneNode(true)) : []));
  // These speak for the page on top (app.css: --bar-*), or are found by name
  for (const name of ["data-bar-top", "data-bar-bottom", "data-bar-note", "data-swipe-back", "data-tab"])
    layer.querySelectorAll(`[${name}]`).forEach((el) => el.removeAttribute(name));
  for (const mask of layer.querySelectorAll("mask[id]")) {
    const id = mask.id;
    mask.id = `${id}-under`;
    layer.querySelectorAll(`[mask="url(#${id})"]`).forEach((el) => el.setAttribute("mask", `url(#${id}-under)`));
  }
  return layer;
}

// ---- The gesture ----

interface Target {
  back: HTMLElement;
  /** What moves. */
  sheet: HTMLElement;
  /** A page of its own; else something on the page, which itself lies under it. */
  page: boolean;
}

/** The back control in there, the innermost if there are more. */
function controlIn(scope: Element): HTMLElement | undefined {
  const inDialog = scope.closest('[role="dialog"]') !== null;
  return [...scope.querySelectorAll<HTMLElement>("[data-swipe-back]")].filter((el) => shown(el) && (inDialog || !el.closest('[role="dialog"]'))).at(-1);
}

function targetAt(at: EventTarget | null): Target | null {
  if (!(at instanceof Element)) return null;
  const dialog = at.closest<HTMLElement>('[role="dialog"], [role="alertdialog"]');
  const scope = dialog ?? pageOf(at);
  // On the page while something modal is open: not this page's turn
  if (!scope || (!dialog && (!scope.querySelector("main") && scope.tagName !== "MAIN"))) return null;
  const back = controlIn(scope);
  if (!back) return null;
  return { back, sheet: back.closest<HTMLElement>("[data-swipe-sheet]") ?? scope, page: !dialog };
}

const narrow = () => window.innerWidth < 640;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const frame = () => new Promise((r) => requestAnimationFrame(r));
/** Right after the page is changed, before it is painted; a frame at most. */
const change = () =>
  new Promise<void>((r) => {
    const done = () => {
      seen.disconnect();
      r();
    };
    const seen = new MutationObserver(done);
    seen.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "style"] });
    requestAnimationFrame(done);
  });

/** Where a back control leads, as it looked. */
function pictureBehind(back: HTMLElement): Picture | undefined {
  const to = back.closest("[data-swipe-to]")?.getAttribute("data-swipe-to") ?? back.getAttribute("href");
  // The newest: an older one may have stood at the same place in the history
  return pictures.filter((p) => (to === null ? p.idx === idxNow() - 1 : p.href === to)).at(-1);
}

/** The page and what lies under it, to be moved together. */
function lift(sheet: HTMLElement, page: boolean, picture: Picture | undefined) {
  swiping = true;
  const width = sheet.offsetWidth;
  const row = document.querySelector(".tab-row");
  const layer = page ? under(picture, !row || !shown(row)) : null;
  if (layer) {
    document.body.append(layer);
    layer.querySelectorAll(SCROLLS).forEach((el, i) => (el.scrollTop = picture?.scrolls[i] ?? 0));
  }
  sheet.setAttribute("data-swiped", page ? "page" : "part");

  const put = (x: number, ms = 0) => {
    const how = ms ? `transform ${ms}ms ${EASE}` : "none";
    sheet.style.transition = how;
    sheet.style.transform = `translateX(${x}px)`;
    if (!layer) return;
    layer.style.transition = how;
    layer.style.transform = `translateX(${(x / width - 1) * PARALLAX * 100}%)`;
    const shade = layer.lastElementChild as HTMLElement;
    shade.style.transition = ms ? `opacity ${ms}ms ${EASE}` : "none";
    shade.style.opacity = String(1 - x / width);
  };
  const clear = () => {
    layer?.remove();
    sheet.removeAttribute("data-swiped");
    sheet.style.removeProperty("transform");
    sheet.style.removeProperty("transition");
    swiping = false;
  };
  const glide = async (x: number, ms: number) => {
    if (still()) ms = 0;
    put(x, ms);
    if (ms) await new Promise((r) => setTimeout(r, ms + 20));
  };

  return { width, put, glide, clear };
}

/** The page a tap opened: in from the right, as soon as it is drawn. */
let opening: object | null = null;
async function slideIn(picture: Picture, before: HTMLElement | undefined) {
  if (still() || !narrow()) return;
  const mine = (opening = {});
  const late = performance.now() + 3000;
  let back: HTMLElement | undefined;
  // Looked for at every change, so it is never painted in place first. Only a
  // page with a way back lies on another
  do {
    await change();
    if (opening !== mine || swiping || performance.now() > late) return;
    back = controlIn(document.body);
  } while (!back || back === before);
  opening = null;
  const sheet = pageOf(back);
  if (!sheet) return;
  const { width, put, glide, clear } = lift(sheet, true, picture);
  put(width);
  await frame();
  await glide(0, SLIDE_MS);
  clear();
}

/** One way back, by finger or by tap. */
function begin({ back, sheet, page }: Target) {
  if (document.activeElement instanceof HTMLElement && sheet.contains(document.activeElement)) document.activeElement.blur();
  const { width, put, glide, clear } = lift(sheet, page, page ? pictureBehind(back) : undefined);
  let x = 0;
  put(0);
  const go = async (ms: number, press?: HTMLElement) => {
    await glide(width, ms);
    // The page may have drawn itself anew meanwhile (a note that arrived)
    const now = back.isConnected ? back : controlIn(sheet);
    if (!now) {
      await glide(0, 200);
      return clear();
    }
    (press ?? now).click();
    // Until the page before stands there, its picture does; a slow network
    // may keep it waiting
    const late = performance.now() + (page ? 5000 : 900);
    while (now.isConnected && shown(now) && performance.now() < late) await frame();
    if (now.isConnected && shown(now)) await glide(0, 200); // it stayed
    else {
      await frame();
      await frame();
    }
    clear();
  };
  return {
    move(dx: number) {
      x = Math.min(width, Math.max(0, dx));
      put(x);
    },
    async end(speed: number) {
      if (goesBack(x, width, speed)) return go(restMs(width - x, speed));
      await glide(0, restMs(x, speed));
      clear();
    },
    tap: (press?: HTMLElement) => go(SLIDE_MS, press),
    async cancel() {
      await glide(0, 160);
      clear();
    },
  };
}

// Its back control pressed by hand, or the tab it lies in: the page slides out,
// then that is really pressed. Without a picture of what lies behind there is nothing to show
document.addEventListener(
  "click",
  (e) => {
    if (!e.isTrusted || e.detail === 0 || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!(e.target instanceof Element)) return;
    const tab = e.target.closest<HTMLElement>("[data-tab][aria-current]") ?? undefined;
    const back = tab ? controlIn(document.body) : e.target.closest<HTMLElement>("[data-swipe-back]");
    if (!back || !narrow()) return;
    if (swiping) return void (e.preventDefault(), e.stopPropagation()); // on its way already
    if (still()) return;
    const target = targetAt(back);
    const behind = pictureBehind(back)?.href.split("?")[0];
    if (!target?.page || target.back !== back || !behind) return;
    if (tab && behind !== `/${tab.dataset.tab}`) return; // it leads further up
    e.preventDefault();
    e.stopPropagation();
    void begin(target).tap(tab);
  },
  true,
);

/** An end of the selected text is near: its handle is being dragged. */
function onSelection(y: number): boolean {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return false;
  const lines = [...selection.getRangeAt(0).getClientRects()];
  return [lines[0], lines.at(-1)].some((r) => r && y > r.top - 30 && y < r.bottom + 30);
}

let listeners = 0;
let stop = () => {};

/** Swipes are heard while at least one back control asks for it. */
export function listen(): () => void {
  if (listeners++ === 0) stop = hear();
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    if (--listeners === 0) stop();
  };
}

const KINDS = ["touchmove", "touchend", "touchcancel"] as const;
const hard = { capture: true, passive: false } as const;

function hear(): () => void {
  let from: { id: number; x: number; y: number; at: number; target: Target } | null = null;
  let run: ReturnType<typeof begin> | null = null;
  let trail: { x: number; t: number }[] = [];

  const onStart = (e: TouchEvent) => {
    if (run) {
      // A second finger: neither here nor there
      if (e.touches.length > 1) {
        if (e.cancelable) e.preventDefault();
        return;
      }
      // The first finger went unheard
      void run.cancel();
      run = null;
    }
    from = null;
    const touch = e.touches[0];
    if (swiping || !touch || e.touches.length > 1 || touch.clientX > EDGE || !narrow()) return;
    const target = onSelection(touch.clientY) ? null : targetAt(e.target);
    if (!target) return;
    from = { id: touch.identifier, x: touch.clientX, y: touch.clientY, at: e.timeStamp, target };
    // What was touched may leave the page meanwhile (the keyboard's tools do):
    // its touches then reach it alone, no longer the document
    const el = e.target as Element;
    const alone = (ev: Event) => {
      if (!el.isConnected) (ev.type === "touchmove" ? onMove : over)(ev as TouchEvent);
      if (ev.type !== "touchmove") KINDS.forEach((kind) => el.removeEventListener(kind, alone, hard));
    };
    KINDS.forEach((kind) => el.addEventListener(kind, alone, hard));
  };
  const onMove = (e: TouchEvent) => {
    const touch = from && [...e.changedTouches].find((t) => t.identifier === from!.id);
    if (!from || !touch) return;
    const dx = touch.clientX - from.x;
    if (!run) {
      if (e.timeStamp - from.at > HELD_MS) return void (from = null);
      const way = heading(dx, touch.clientY - from.y);
      if (way === "other" || !e.cancelable || !from.target.back.isConnected) from = null;
      if (way !== "back" || !from) return;
      run = begin(from.target);
      trail = [];
    }
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    trail.push({ x: touch.clientX, t: e.timeStamp });
    if (trail.length > 5) trail.shift();
    run.move(dx);
  };
  const over = (e: TouchEvent) => {
    if (!from || ![...e.changedTouches].some((t) => t.identifier === from!.id)) return;
    const was = run;
    from = run = null;
    if (!was) return;
    if (e.cancelable) e.preventDefault(); // no press where it ended
    e.stopPropagation();
    if (e.type === "touchcancel") return void was.cancel();
    const [first, last] = [trail[0], trail.at(-1)];
    // Held still before letting go: no flick
    const speed = first && last && last.t > first.t && e.timeStamp - last.t < 80 ? (last.x - first.x) / (last.t - first.t) : 0;
    void was.end(speed);
  };

  document.addEventListener("touchstart", onStart, hard);
  document.addEventListener("touchmove", onMove, hard);
  document.addEventListener("touchend", over, hard);
  document.addEventListener("touchcancel", over, hard);
  return () => {
    // Mid-swipe the back control may go: the swipe is finished by its end
    document.removeEventListener("touchstart", onStart, hard);
    document.removeEventListener("touchmove", onMove, hard);
    document.removeEventListener("touchend", over, hard);
    document.removeEventListener("touchcancel", over, hard);
    if (run) void run.cancel();
    from = run = null;
  };
}
