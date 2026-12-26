import { FileText, X } from "lucide-react";
import { useEffect, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { lazyModule } from "~/lib/lazy-module";
import { readDraft } from "~/lib/note-drafts";
import { dismissNotice, mountPlace, useNotice } from "~/lib/notices";
import { cn, focusRing } from "~/lib/utils";
import { closeTheNote, type OpenNote } from "./open-note";

const addVerse = lazyModule(() => import("./add-verse"));

/**
 * The note you are working in, while you read (docs/open-note-spec.md 2): over a
 * phone's tabs, at the foot of a wider screen whose note is a drawer. All of it
 * but the cross leads back to the note. What is said about the note ("John 3:16
 * added · Undo") takes the title's line. Its look is `open-note` in app.css.
 */
export function NoteBar({ note, onBack, over, ref }: { note: OpenNote; onBack: () => void; /** Floats over the tabs. */ over?: boolean; ref?: Ref<HTMLElement> }) {
  const { t } = useTranslation();
  const notice = useNotice("note");
  // Said here it goes with the bar (first: leaving, a place hands on what is
  // left there); what failed stays, wherever it can be seen
  const said = notice && notice.kind !== "error" ? notice.id : null;
  useEffect(() => () => void (said !== null && dismissNotice(said)), [said]);
  useEffect(() => {
    if (!notice?.ms) return;
    const timer = window.setTimeout(() => dismissNotice(notice.id), notice.ms);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => mountPlace("note"), []);
  // Words kept here that couldn't be sent: once more, now the app is open
  useEffect(() => {
    if (readDraft(note.id)) void addVerse.load().then((m) => m.sendKept(note.id), () => undefined);
  }, [note.id]);
  const title = note.title || t("note.untitled");
  const action = notice?.action;
  return (
    <aside ref={ref} aria-label={t("tabs.openNote")} data-bar-note="" data-over={over ? "" : undefined} className="open-note">
      <button type="button" data-spot-own="" className={cn("open-note-back", focusRing)} onClick={onBack} aria-label={`${t("note.backToNote")}, ${title}`}>
        <FileText aria-hidden />
        <span>
          <span className={notice ? "open-note-said" : "open-note-title"}>{notice?.message ?? title}</span>
          <span className="open-note-way">{t("note.backToNote")}</span>
        </span>
      </button>
      {action && (
        <button
          type="button"
          className={cn("open-note-undo", focusRing)}
          onClick={() => {
            dismissNotice(notice.id);
            void action.run();
          }}
        >
          {action.label}
        </button>
      )}
      <button type="button" className={cn("open-note-close", focusRing)} onClick={() => closeTheNote()} aria-label={t("note.close")}>
        <X aria-hidden />
      </button>
      <span role="status" className="sr-only">
        {notice?.message}
      </span>
    </aside>
  );
}
