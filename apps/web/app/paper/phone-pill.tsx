import type { TFunction } from "i18next";
import { Smartphone } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { announce } from "~/lib/announce";
import "../locales/ask-phone";
import { cn } from "~/lib/utils";
import { caretLine, clearArea } from "../reader/note-scroll";
import { asks, goOnWithout, readAgain } from "./ask-phone";
import type { PaperProblem } from "./paper-api";
import type { PhoneAsk, Pill } from "./pill-state";

/** Why the phone couldn't be asked; the sheet's own words speak of pages that
 * are still there, and here there are none yet. */
function problemWords(t: TFunction, problem: PaperProblem): { text: string; again: boolean } {
  switch (problem) {
    case "offline":
      return { text: t("askPhone.offline"), again: true };
    case "user":
      return { text: t("paper.problem.user"), again: false };
    case "busy":
      return { text: t("paper.problem.busy"), again: false };
    case "photos_full":
      return { text: t("paper.problem.photosFull"), again: false };
    case "unavailable":
    case "budget":
    case "storage":
      return { text: t("askPhone.wait"), again: false };
    default:
      return { text: t("askPhone.failed"), again: true };
  }
}

/** What the phone is doing for this note, floating at the foot of it. Never in
 * the way of the writing: the caret stays in the text, also when it is used. */
export function PhonePill({ at, ask, pill }: { at: HTMLElement; ask: PhoneAsk; pill: Pill }) {
  const { t } = useTranslation();
  const cancel = (
    <Button variant="ghost" size="touch" onClick={() => asks.cancel(ask.id)}>
      {t("paper.reading.cancel")}
    </Button>
  );
  const again = (label: string, onClick: () => void) => (
    <Button variant="soft" size="touch" onClick={onClick}>
      {label}
    </Button>
  );
  const askAgain = () => asks.again(ask.noteId);

  switch (pill.is) {
    case "waiting":
      return <Floating at={at} text={t(`askPhone.${pill.say}`)} children={cancel} />;
    case "scanning":
      return <Floating at={at} text={t("askPhone.scanning")} children={cancel} />;
    case "reading":
      return <Floating at={at} text={t("paper.note.adding")} children={cancel} />;
    case "problem": {
      const said = problemWords(t, pill.problem);
      return (
        <Floating at={at} text={said.text}>
          {said.again && again(t("paper.problem.retry"), askAgain)}
          <Button variant="ghost" size="touch" onClick={() => asks.cancel(ask.id)}>
            {t("paper.note.dismiss")}
          </Button>
        </Floating>
      );
    }
    case "failed":
      return (
        <Floating at={at} text={t(pill.trouble === "wait" ? "askPhone.wait" : `paper.trouble.${pill.trouble}`, { n: pill.n })} long>
          {pill.again === "scan" && again(t("paper.tray.retake"), askAgain)}
          {pill.again === "retry" && again(t("paper.trouble.retry"), () => void readAgain(ask.id, pill.pageId))}
          {pill.skip ? (
            <Button variant="ghost" size="touch" onClick={() => void goOnWithout(ask.id, pill.pageId)}>
              {t("paper.trouble.skip", { n: pill.n })}
            </Button>
          ) : (
            cancel
          )}
        </Floating>
      );
  }
}

/** "The page is added", for a page that came while they were writing. */
export function AddedPill({ at, undo, onUndo, onClose }: { at: HTMLElement; undo: boolean; onUndo: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Floating at={at} text={t("paper.note.inserted")} quiet>
      {undo && (
        <Button variant="soft" size="touch" onClick={onUndo}>
          {t("paper.note.undo")}
        </Button>
      )}
      <Button variant="ghost" size="touch" onClick={onClose}>
        {t("paper.note.dismiss")}
      </Button>
    </Floating>
  );
}

/** `quiet`: somebody else reads it out. `long`: with little room, the buttons go
 * under the words. */
function Floating({ at, text, quiet = false, long = false, children }: { at: HTMLElement; text: string; quiet?: boolean; long?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  useRoom(at, box);
  // Said once, not a live region: its buttons would be read out with it
  useEffect(() => {
    if (!quiet) announce(text);
  }, [text, quiet]);
  useFocusBack(at, box);
  return createPortal(
    // Listens only: a press leaves the caret in the text
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div ref={box} role="group" aria-label={t("paper.title")} data-phone-pill="" className="note-strip note-pill" onMouseDown={(e) => e.preventDefault()}>
      <Smartphone aria-hidden className="size-[1.125rem] shrink-0 text-paper-accent" />
      <p className={cn("min-w-0 flex-1 text-phone font-medium text-pretty text-foreground", long ? "basis-64 py-1" : "basis-28")}>{text}</p>
      <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
    </div>,
    at,
  );
}

const ROOM = "--note-pill";
const SPACE = "--note-pill-space";

/** Room for it under the text, so the last line can be scrolled out from under
 * it and a caret is never brought in there. Nothing moves when it goes: the
 * space at the end stays until the page is scrolled away from it. */
function useRoom(at: HTMLElement, box: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const vp = at.parentElement?.querySelector<HTMLElement>('.note-page > [data-slot="scroll-area-viewport"]');
    const el = box.current;
    if (!vp || !el) return;
    const fit = () => {
      const px = `${el.offsetHeight + 16}px`;
      if (vp.style.getPropertyValue(ROOM) === px) return;
      vp.style.setProperty(ROOM, px);
      vp.style.setProperty(SPACE, px);
      const active = document.activeElement;
      const text = active instanceof HTMLElement && active.isContentEditable && vp.contains(active) ? active : null;
      const under = text && caretLine(text);
      const { bottom } = clearArea(vp);
      if (under && under.bottom > bottom && under.top < vp.getBoundingClientRect().bottom) vp.scrollTop += under.bottom - bottom;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => {
      ro.disconnect();
      vp.style.removeProperty(ROOM);
      const drop = () => {
        // Another has come meanwhile: the space is its
        if (vp.style.getPropertyValue(ROOM)) return vp.removeEventListener("scroll", drop);
        const top = vp.scrollTop;
        const space = vp.style.getPropertyValue(SPACE);
        vp.style.removeProperty(SPACE);
        if (vp.scrollHeight - vp.clientHeight >= top) return vp.removeEventListener("scroll", drop);
        vp.style.setProperty(SPACE, space);
        vp.scrollTop = top;
      };
      vp.addEventListener("scroll", drop, { passive: true });
      requestAnimationFrame(drop);
    };
  }, [at, box]);
}

/** A button of it that had the focus is gone: back to the text. */
function useFocusBack(at: HTMLElement, box: React.RefObject<HTMLElement | null>) {
  const had = useRef(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const back = () => {
      if (!had.current || (document.activeElement && document.activeElement !== document.body)) return;
      had.current = false;
      at.parentElement?.querySelector<HTMLElement>('[data-tour="note-editor"] :is([contenteditable="true"], textarea)')?.focus({ preventScroll: true });
    };
    const on = () => void (had.current = true);
    const off = (e: FocusEvent) => {
      if (e.relatedTarget) had.current = false;
    };
    el.addEventListener("focusin", on);
    el.addEventListener("focusout", off);
    const gone = new MutationObserver(back);
    gone.observe(el, { childList: true, subtree: true });
    return () => {
      el.removeEventListener("focusin", on);
      el.removeEventListener("focusout", off);
      gone.disconnect();
      requestAnimationFrame(back);
    };
  }, [at, box]);
}
