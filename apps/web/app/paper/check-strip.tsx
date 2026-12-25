import { bookName, type PaperCheck } from "@biblestdy/shared";
import { Check } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { bookLocale } from "~/lib/book-name";
import { lazyModule, useLazyModule } from "~/lib/lazy-module";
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
export function CheckQuestion({ checks, mobile, onSeePage, onDone }: { checks: Checks; mobile: boolean; onSeePage?: () => void; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const locale = bookLocale(i18n.language);
  const { check, at, found, busy } = checks;
  const total = checks.checks.length;
  const next = useRef<HTMLButtonElement>(null);
  const done = check?.done === true;

  // The answer just pressed is gone: the focus goes to the way on
  const was = useRef({ id: check?.id, done });
  useEffect(() => {
    const before = was.current;
    was.current = { id: check?.id, done };
    if (before.id === check?.id && done && !before.done) next.current?.focus({ preventScroll: true });
  }, [check?.id, done]);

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
  const last = at === total - 1;
  return (
    <div className="flex flex-col gap-2 @min-[42rem]:flex-row @min-[42rem]:flex-wrap @min-[42rem]:items-center @min-[42rem]:gap-x-4">
      <p role="status" className="text-reading text-pretty">
        {total > 1 && <span className="mr-2 text-control text-muted-foreground tabular-nums">{t("paper.check.step", { n: at + 1, total })}</span>}
        {t(`paper.check.${q.key}`, { quote: q.quote, label: q.label })}
      </p>
      {done ? (
        <p className="flex min-h-[48px] items-center gap-2 text-phone text-muted-foreground">
          <Check aria-hidden className="size-5" />
          {t("paper.check.answered")}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {answersOf(check, found).map((a, i) => (
            <Button
              key={label(a)}
              variant={i === 0 && a.kind !== "pickBook" ? "secondary" : "outline"}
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
      <div className="-mx-1 flex flex-wrap items-center gap-x-1 gap-y-1 @min-[42rem]:ml-auto">
        {total > 1 && (
          <Button variant="ghost" size="touch" className="px-2" aria-disabled={at === 0} onClick={() => checks.go(at - 1)}>
            {t("paper.check.previous")}
          </Button>
        )}
        {!last && (
          <Button ref={next} variant="ghost" size="touch" className="px-2" onClick={() => checks.go(at + 1)}>
            {t("paper.check.next")}
          </Button>
        )}
        {onSeePage && (
          <Button variant="ghost" size="touch" className="px-2" onClick={onSeePage}>
            {t("paper.note.see")}
          </Button>
        )}
        <Button ref={last ? next : undefined} variant={last && done ? "default" : "ghost"} size="touch" className="ml-auto px-2" onClick={onDone}>
          {t("paper.check.done")}
        </Button>
      </div>
      <WordDialog key={check.id} check={check} open={checks.asking === "word"} onGive={checks.giveWord} />
      <VerseDialog open={checks.asking === "verse"} mobile={mobile} onGive={checks.giveVerse} />
    </div>
  );
}

/** The verse picker of the note's own "+ Verse". */
function VerseDialog({ open, mobile, onGive }: { open: boolean; mobile: boolean; onGive: Checks["giveVerse"] }) {
  const { value } = useLazyModule(versePicker, open);
  return value ? <value.VersePicker open={open} mobile={mobile} onClose={(ref) => onGive(ref)} /> : null;
}

/** Typing a word that was misread, or couldn't be read, with its line around it. */
function WordDialog({ check, open, onGive }: { check: PaperCheck; open: boolean; onGive: Checks["giveWord"] }) {
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(check.kind === "word" ? check.quote : "");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onGive()}>
      {/* High up: a phone's keyboard takes the lower half */}
      <DialogContent showCloseButton={false} aria-describedby={undefined} initialFocus={input} className="top-[10%] translate-y-0 gap-4 p-5 sm:top-[25%] sm:max-w-md">
        <DialogTitle className="font-serif">{t("paper.check.writeTitle")}</DialogTitle>
        {(check.before || check.after) && (
          <p className="font-serif text-reading text-pretty">
            {check.before && `…${check.before}`}
            <span className="border-b-2 border-foreground px-1">{text || "      "}</span>
            {check.after && `${check.after}…`}
          </p>
        )}
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) onGive(text);
          }}
        >
          <label htmlFor={id} className="text-phone font-medium">
            {t("paper.check.writeLabel")}
          </label>
          <Input ref={input} id={id} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" className="h-12 text-reading md:text-reading" />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="touch" disabled={!text.trim()}>
              {t("paper.check.save")}
            </Button>
            <Button type="button" variant="outline" size="touch" onClick={() => onGive()}>
              {t("paper.check.cancel")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
