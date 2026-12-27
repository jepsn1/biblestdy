import type { TFunction } from "i18next";
import { Smartphone } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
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
 * the way of the writing: the caret stays in the text, also when it is used.
 * On a note with nothing in it (`blank`) it is what the page is there for: a
 * card in the middle, until something is written. */
export function PhonePill({ at, ask, pill, blank }: { at: HTMLElement; ask: PhoneAsk; pill: Pill; blank: boolean }) {
  const { t } = useTranslation();
  const card = useUntouched(at) && blank;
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
      return card ? (
        <Floating at={at} title={t("askPhone.title")} text={t(pill.say === "nothing" ? "askPhone.nothing" : `askPhone.${pill.say}Long`)} children={cancel} />
      ) : (
        <Floating at={at} text={t(`askPhone.${pill.say}`)} children={cancel} />
      );
    case "scanning":
    case "reading": {
      const doing = t(pill.is === "scanning" ? "askPhone.scanning" : "paper.note.adding");
      return card ? <Floating at={at} title={doing} text={t("askPhone.into")} children={cancel} /> : <Floating at={at} text={doing} children={cancel} />;
    }
    case "problem": {
      const said = problemWords(t, pill.problem);
      return (
        <Floating at={at} title={card ? t("askPhone.title") : undefined} text={said.text}>
          {said.again && again(t("paper.problem.retry"), askAgain)}
          <Button variant="ghost" size="touch" onClick={() => asks.cancel(ask.id)}>
            {t("paper.note.dismiss")}
          </Button>
        </Floating>
      );
    }
    case "failed":
      return (
        <Floating at={at} title={card ? t("askPhone.title") : undefined} text={t(pill.trouble === "wait" ? "askPhone.wait" : `paper.trouble.${pill.trouble}`, { n: pill.n })} long>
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

/** False from the first letter typed in the note: its saved text comes later. */
function useUntouched(at: HTMLElement) {
  const [untouched, setUntouched] = useState(true);
  useEffect(() => {
    const frame = at.parentElement;
    const on = () => setUntouched(false);
    frame?.addEventListener("beforeinput", on, { once: true });
    return () => frame?.removeEventListener("beforeinput", on);
  }, [at]);
  return untouched;
}

/** `title`: the card. `quiet`: somebody else reads it out. `long`: with little
 * room, the buttons go under the words. */
function Floating({ at, title, text, quiet = false, long = false, children }: { at: HTMLElement; title?: string; text: string; quiet?: boolean; long?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const card = title !== undefined;
  useRoom(at, box, !card);
  // Said once, not a live region: its buttons would be read out with it
  useEffect(() => {
    if (!quiet) announce(title ? `${title}. ${text}` : text);
  }, [title, text, quiet]);
  useFocusBack(at, box);
  return createPortal(
    // Listens only: a press leaves the caret in the text
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div ref={box} role="group" aria-label={t("paper.title")} data-phone-pill="" className={card ? "note-wait" : "note-strip note-pill"} onMouseDown={(e) => e.preventDefault()}>
      <Smartphone aria-hidden className={cn("shrink-0 text-paper-accent", card ? "size-[2rem]" : "size-[1.125rem]")} />
      {card ? (
        <div className="flex flex-col gap-1">
          <p className="text-lead font-semibold text-balance text-foreground">{title}</p>
          <p className="text-phone text-pretty text-muted-foreground">{text}</p>
        </div>
      ) : (
        <p className={cn("min-w-0 flex-1 text-phone font-medium text-pretty text-foreground", long ? "basis-64 py-1" : "basis-28")}>{text}</p>
      )}
      <div className={cn("flex flex-wrap items-center gap-2", card ? "justify-center" : "ml-auto")}>{children}</div>
    </div>,
    at,
  );
}

const ROOM = "--note-pill";
const SPACE = "--note-pill-space";

/** Room for it under the text, so the last line can be scrolled out from under
 * it and a caret is never brought in there. Nothing moves when it goes: the
 * space at the end stays until the page is scrolled away from it. */
function useRoom(at: HTMLElement, box: React.RefObject<HTMLElement | null>, on: boolean) {
  useLayoutEffect(() => {
    if (!on) return;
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
  }, [at, box, on]);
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
