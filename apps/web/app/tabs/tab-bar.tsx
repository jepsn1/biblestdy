import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useNavigation } from "react-router";
import { useLazyModule, whenIdle } from "~/lib/lazy-module";
import "../locales/tabs";
import { askCaret, noteBar, useOpenNote } from "../reader/open-note";
import { tabAgain, useBarBottom, useBarNote, useKeyboardCover, useTabBarHidden, useTabPhone } from "./bar-state";
import { goUp, markTrail, placeOf, switchTab } from "./tab-history";
import { TabIcon } from "./tab-icons";
import { keptHref } from "./tab-memory";
import { TabMessage } from "./tab-message";
import { placesIn, slideTabs, type Places } from "./tab-slide";
import { isAbout, isOpenNote, lastReadPage, TAB_ROOT, tabOf, type Tab } from "./tabs";
import { memory, saveSoon, started } from "./use-tab-spot";
import { wordFit } from "./word-fit";

const CAPSULE = ["read", "notes", "settings"] as const;

/** Where a tab leads: back to where it was left; Notes to the note you are
 * working in (`working`: its id), when you come from the text. */
function hrefOf(tab: Tab, working?: string): string {
  if (tab === "notes" && working) {
    const at = memory.href("notes") ?? "";
    return at.split("?")[0] === `/notes/${working}` ? at : `/notes/${working}`;
  }
  if (tab !== "read") return memory.href(tab) ?? TAB_ROOT[tab];
  return memory.href("read") ?? lastReadPage(localStorage.getItem("lastRead"));
}

/**
 * A phone's bottom row (docs/phone-tabs-spec.md): Read, Notes and Settings in a
 * capsule, Search as a round button beside it. Mounted once at the app root, so
 * it stands still while the pages change; below 640 only. Its look is `tab-row`
 * in app.css. It keeps where each tab was, and how Back behaves (tab-history).
 */
export function TabBar() {
  const phone = useTabPhone();
  const { pathname, search } = useLocation();
  // Once per page: on the way back the history is ahead of what is on screen
  const place = useMemo(() => placeOf(pathname), [pathname]);

  // Kept on a wide screen too: a phone turned upright is where it was
  useLayoutEffect(() => {
    markTrail(pathname + search);
    if (!place) return;
    started();
    // Read says itself which chapter it shows (routes/read.tsx): a wrong
    // address must not take the tab over
    if (place === "read" || isAbout(pathname)) return;
    memory.visit(place, keptHref(place, { pathname, search }));
    saveSoon();
  }, [place, pathname, search]);

  return phone && place ? <Row place={place} openNote={isOpenNote(pathname)} at={pathname + search} /> : null;
}

function Row({ place, openNote, at }: { place: Tab; openNote: boolean; at: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const covered = useTabBarHidden();
  const keyboard = useKeyboardCover();
  const hidden = covered || keyboard !== null;
  // The tab lights up at once, before its page has loaded
  const next = useNavigation().location;
  const current = (next && tabOf(next.pathname)) ?? place;
  // Its word fades in when the tab changes, not when the row comes back
  const [shown, setShown] = useState({ current, moved: false, from: current });
  if (shown.current !== current) setShown({ current, moved: !hidden, from: shown.current });
  else if (hidden && shown.moved) setShown({ current, moved: false, from: current });

  // The other tabs' code comes in once this page has settled: they open at once,
  // and without a network too
  const [idle, setIdle] = useState(false);
  useEffect(() => whenIdle(() => setIdle(true)), []);

  const working = useOpenNote();
  const bar = useBarNote();
  const { value: open } = useLazyModule(noteBar, !!working);
  /** "Back to note": its caret stands where it was left, ready to write. */
  function toNote(id: string) {
    askCaret()(id);
    switchTab("notes", hrefOf("notes", id), hrefOf("read"), navigate);
  }

  const row = useBarBottom();
  const capsule = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const places = useRef<Places>(null);
  const word = current === "search" ? "" : t(`tabs.${current}`);
  useLayoutEffect(() => {
    const box = capsule.current;
    const rule = ruler.current;
    if (!box || !rule || hidden) return;
    const fit = () => {
      if (word) fitWord();
      places.current = placesIn(box);
    };
    const fitWord = () => {
      const rem = parseFloat(getComputedStyle(rule).fontSize);
      const { size, under } = wordFit({ row: box.clientWidth - 8, narrow: window.innerWidth < 360, perPx: rule.offsetWidth / rem, rem });
      box.style.setProperty("--tab-word", `${size}px`);
      box.toggleAttribute("data-under", under);
    };
    const before = places.current;
    fit();
    if (shown.moved && before) slideTabs(box, before, shown.from, shown.current);
    // The screen turned, the text size changed, the typeface arrived
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    ro.observe(rule);
    return () => ro.disconnect();
  }, [word, hidden, shown]);

  function press(e: MouseEvent, tab: Tab) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (tab !== current) return switchTab(tab, hrefFrom(tab), hrefOf("read"), navigate);
    if (tab === "read" || tab !== place) return; // the place is never lost; or it is still loading
    if (at === TAB_ROOT[tab]) tabAgain(tab);
    // An open note: to the list it was opened from
    else goUp(openNote ? at.replace(/\/[^/?]+(?=\?|$)/, "") : TAB_ROOT[tab], navigate);
  }
  const hrefFrom = (tab: Tab) => hrefOf(tab, place === "read" ? working?.id : undefined);
  const link = (tab: Tab) => ({
    to: hrefFrom(tab),
    onClick: (e: MouseEvent) => press(e, tab),
    prefetch: idle ? ("render" as const) : ("none" as const),
    draggable: false,
    "data-tab": tab,
    "data-no-press": "",
    "aria-current": tab === current ? ("page" as const) : undefined,
    // Said also where only the icon shows
    "aria-label": t(`tabs.${tab}`),
  });

  return (
    <>
      {!hidden && <div aria-hidden data-ground={place} className="tab-fade" />}
      <nav {...row} aria-label={t("tabs.label")} hidden={hidden} data-moved={shown.moved || undefined} data-slid={(shown.moved && shown.from !== "search" && current !== "search") || undefined} className="tab-row">
        <div ref={capsule} className="tab-capsule">
          {CAPSULE.map((tab) => (
            <Link key={tab} {...link(tab)} className="tab">
              <span className="tab-icon">
                <TabIcon tab={tab} current={tab === current} />
              </span>
              {tab === current && <span className="tab-word">{word}</span>}
            </Link>
          ))}
          <span ref={ruler} aria-hidden className="tab-ruler">
            {word}
          </span>
        </div>
        <Link {...link("search")} className="tab tab-search">
          <TabIcon tab="search" current={current === "search"} />
        </Link>
      </nav>
      {working && open && place === "read" && !hidden && <open.NoteBar ref={bar} note={working} over onBack={() => toNote(working.id)} />}
      {!covered && !openNote && <TabMessage keyboard={keyboard} />}
    </>
  );
}
