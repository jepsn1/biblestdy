import { bookName, type PaperCheck } from "@biblestdy/shared";
import { Check } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { useBackCloses } from "~/lib/back-closes";
import { bookLocale } from "~/lib/book-name";
import { lazyModule, useLazyModule } from "~/lib/lazy-module";
import { cn } from "~/lib/utils";
import { answersOf, questionOf, type Answer } from "./checks";
import type { Checks } from "./use-checks";

const versePicker = lazyModule(() => import("../reader/verse-picker"));

/** Its answer changes the note, so the text must be there to change. */
const CHANGES: Record<Answer["kind"], boolean> = {
  yes: false, leave: false, done: false, noBook: false,
  alternative: true, fix: true, write: true, link: true, otherVerse: true, pickVerse: true, book: true, otherBook: true, pickBook: true,
};

/** One question and its answers, the same under the note's title and under
 * the photo. */
export function CheckQuestion({
  checks,
  mobile,
  underPhoto = false,
  onSeePage,
  onDone,
}: {
  checks: Checks;
  mobile: boolean;
  /** The photo is over the text: the question brings its line with it, and a
   * word is typed right here, with the photo in view. */
  underPhoto?: boolean;
  onSeePage?: () => void;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const { check, at, found, busy } = checks;
  const total = checks.checks.length;
  const next = useRef<HTMLButtonElement>(null);
  const finish = useRef<HTMLButtonElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const done = check?.done === true;
  const last = at === total - 1;
  const typing = underPhoto && checks.asking === "word";
  useBackCloses(mobile && typing, () => checks.giveWord());

  /** Later: what was pressed is gone, and until then the photo's dialog, or
   * the words shown in the text, take the focus for themselves. */
  const focusSoon = (what: { current: HTMLElement | null }) => {
    const timer = window.setTimeout(() => what.current?.focus({ preventScroll: true }), 30);
    return () => window.clearTimeout(timer);
  };
  // Asked for, or moved to or from the photo: the question is what comes next
  useEffect(() => focusSoon(question), []);

  // Answered: the way on
  const was = useRef({ id: check?.id, done });
  useEffect(() => {
    const before = was.current;
    was.current = { id: check?.id, done };
    if (before.id === check?.id && done && !before.done) return focusSoon(last ? finish : next);
  }, [check?.id, done, last]);
  // The word field given up: the question again
  const wasTyping = useRef(false);
  useEffect(() => {
    const before = wasTyping.current;
    wasTyping.current = typing;
    if (before && !typing && !done) return focusSoon(question);
  }, [typing, done]);

  if (!check) return null;
  const q = questionOf(check, found);
  const label = (a: Answer): string => {
    switch (a.kind) {
      case "book":
        return bookName(a.book, locale);
      case "alternative":
        return a.text;
      default:
        return t(`paper.check.${a.kind}`);
    }
  };
  return (
    <div className="flex flex-col gap-2 @min-[42rem]:flex-row @min-[42rem]:flex-wrap @min-[42rem]:items-center @min-[42rem]:gap-x-4">
      <p ref={question} tabIndex={-1} role="status" data-check-question="" className="text-reading text-pretty outline-none">
        {total > 1 && <span className="mr-2 text-control text-muted-foreground tabular-nums">{t("paper.check.step", { n: at + 1, total })}</span>}
        {t(`paper.check.${q.key}`, { quote: q.quote, label: q.label })}
      </p>
      {underPhoto && !typing && q.key !== "book" && q.key !== "lost" && (
        <InItsLine check={check}>{check.kind !== "unreadable" && check.quote}</InItsLine>
      )}
      {typing ? (
        <WordForm key={check.id} check={check} busy={busy} onGive={checks.giveWord} />
      ) : done ? (
        <p className="flex min-h-[48px] items-center gap-2 text-phone text-muted-foreground">
          <Check aria-hidden className="size-5" />
          {t("paper.check.answered")}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {answersOf(check, found).map((a, i) => (
            <Button
              key={label(a)}
              // The likely one leads
              variant={i === 0 && a.kind !== "pickBook" ? "paper" : "soft"}
              size="touch"
              disabled={CHANGES[a.kind] && !checks.ready}
              aria-disabled={busy}
              onClick={() => checks.answer(a)}
            >
              {label(a)}
            </Button>
          ))}
        </div>
      )}
      <p role="alert" className="text-phone text-destructive empty:hidden">
        {checks.failed ? t("paper.check.failed") : ""}
      </p>
      {/* While a word is typed under the photo, that is all there is to do.
          Large text: the answers scroll, the way on stays in sight */}
      <div className={cn("-mx-1 flex flex-wrap items-center gap-x-1 gap-y-1 @max-[14rem]:mx-0 @max-[14rem]:gap-x-2 @min-[42rem]:ml-auto", typing && "hidden", underPhoto && "sticky -bottom-3 z-10 bg-page md:bg-float")}>
        {total > 1 && (
          <Button variant="ghost" size="touch" className="px-2 @max-[14rem]:px-0" aria-disabled={at === 0} onClick={() => at > 0 && checks.go(at - 1)}>
            {t("paper.check.previous")}
          </Button>
        )}
        {total > 1 && (
          // Stays when there is no next: the focus may be on it
          <Button ref={next} variant={done && !last ? "paper" : "ghost"} size="touch" className={done && !last ? "px-4" : "px-2 @max-[14rem]:px-0"} aria-disabled={last} onClick={() => !last && checks.go(at + 1)}>
            {t("paper.check.next")}
          </Button>
        )}
        {onSeePage && (
          <Button variant="ghost" size="touch" className="px-2" onClick={onSeePage}>
            {t("paper.note.see")}
          </Button>
        )}
        <Button ref={finish} variant={last && done ? "paper" : "ghost"} size="touch" className={cn("ml-auto", last && done ? "px-4" : "px-2 @max-[14rem]:px-0")} onClick={onDone}>
          {t("paper.check.done")}
        </Button>
      </div>
      {!underPhoto && <WordDialog check={check} mobile={mobile} open={checks.asking === "word"} busy={busy} onGive={checks.giveWord} />}
      <VerseDialog open={checks.asking === "verse"} mobile={mobile} onGive={checks.giveVerse} />
    </div>
  );
}

/** The verse picker of the note's own "Insert verse". */
function VerseDialog({ open, mobile, onGive }: { open: boolean; mobile: boolean; onGive: Checks["giveVerse"] }) {
  useBackCloses(open && mobile, () => onGive());
  const { value } = useLazyModule(versePicker, open);
  return value ? <value.VersePicker open={open} mobile={mobile} onClose={(ref) => onGive(ref)} /> : null;
}

/** The words asked about with those around them, as the note has them. */
function InItsLine({ check, children }: { check: PaperCheck; children: ReactNode }) {
  if (!check.before && !check.after) return null;
  return (
    <p data-check-line="" className="font-serif text-reading text-pretty break-words">
      {check.before && `…${check.before}`}
      <span className="border-b-2 border-foreground px-1">{children || "\u2003\u2003\u2003"}</span>
      {check.after && `${check.after}…`}
    </p>
  );
}

/** Typing a word that was misread, or couldn't be read, in a dialog. */
function WordDialog({ check, mobile, open, busy, onGive }: { check: PaperCheck; mobile: boolean; open: boolean; busy: boolean; onGive: Checks["giveWord"] }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  useBackCloses(open && mobile, () => onGive());
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onGive()}>
      {/* High up: a phone's keyboard takes the lower half */}
      <DialogContent ref={box} showCloseButton={false} aria-describedby={undefined} initialFocus={() => box.current?.querySelector("input") ?? true} className="top-[10%] translate-y-0 sm:top-[25%]">
        <DialogTitle>{t("paper.check.writeTitle")}</DialogTitle>
        <WordForm key={check.id} check={check} busy={busy} onGive={onGive} dialog />
      </DialogContent>
    </Dialog>
  );
}

/** Its line, growing with what is typed, and the field. */
function WordForm({ check, busy, onGive, dialog = false }: { check: PaperCheck; busy: boolean; onGive: Checks["giveWord"]; dialog?: boolean }) {
  const { t } = useTranslation();
  const id = useId();
  const [text, setText] = useState(check.kind === "word" ? check.quote : "");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  const save = (
    <Button type="submit" variant="paper" size="touch" disabled={!text.trim()}>
      {t("paper.check.save")}
    </Button>
  );
  const cancel = (
    <Button type="button" variant="ghost" size="touch" onClick={() => onGive()}>
      {t("paper.check.cancel")}
    </Button>
  );
  return (
    <form
      className={cn("flex flex-col", dialog ? "gap-6" : "gap-3")}
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && !busy) onGive(text);
      }}
    >
      <InItsLine check={check}>{text}</InItsLine>
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="label">
          {t("paper.check.writeLabel")}
        </label>
        <Input ref={input} id={id} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" />
      </div>
      {dialog ? (
        <DialogFooter>
          {cancel}
          {save}
        </DialogFooter>
      ) : (
        // Under the photo: one line, so the photo keeps its room
        <div className="flex flex-wrap gap-2">
          {save}
          {cancel}
        </div>
      )}
    </form>
  );
}
