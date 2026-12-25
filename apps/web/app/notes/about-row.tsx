import type { NoteAbout } from "@biblestdy/shared";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Chip } from "~/components/chip";
import { useBookName } from "~/lib/book-name";
import { lazyModule, preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import "../locales/notes-home";
import { aboutLabel } from "./about-label";
import type { AboutPickerProps } from "./about-picker";

/** The picker (Dialog, Drawer, the books) is a chunk of its own. */
const picker = lazyModule(() => import("./about-picker"));
export function AboutPicker(props: AboutPickerProps) {
  useEffect(() => preloadWhenIdle(picker), []);
  const { value } = useLazyModule(picker, props.open);
  return value ? <value.AboutPicker {...props} /> : null;
}

/**
 * "About Leviticus, chapter 14 · Change" under the note's title: where the
 * note stands. Not chosen, it asks; `offer` (the first book a note from
 * paper links) is then one tap away, never set by itself.
 */
export function AboutRow({
  about,
  offer,
  onOpen,
  onAccept,
}: {
  about: NoteAbout | null;
  offer: string | null;
  /** Opens the picker. */
  onOpen: () => void;
  onAccept: (about: NoteAbout) => void;
}) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  return (
    <div data-tour="note-about" className="flex flex-wrap items-center gap-x-2">
      <button
        type="button"
        aria-haspopup="dialog"
        onPointerDown={picker.preload}
        onClick={onOpen}
        className="-mx-1.5 flex min-h-[48px] min-w-0 flex-wrap items-center gap-x-2.5 rounded-control px-1.5 py-1 text-left text-phone row-answers pointer-fine:min-h-[40px]"
      >
        {about ? (
          <>
            <span className="min-w-0 hyphens-auto">{aboutLabel(t, about, nameOf)}</span>
            <span className="text-muted-foreground underline underline-offset-4">{t("notesHome.change")}</span>
          </>
        ) : (
          <span className="text-muted-foreground underline underline-offset-4">{t("notesHome.aboutAsk")}</span>
        )}
      </button>
      {!about && offer && (
        // Lower than what a finger may hit: it stands clear of its neighbours
        <Chip
          onClick={() => onAccept({ book: offer })}
          className="relative my-[6px] min-h-[36px] px-3.5 py-1 after:absolute after:inset-x-0 after:-inset-y-[6px] after:content-[''] pointer-fine:my-[2px]"
        >
          {t("notesHome.aboutGuess", { book: nameOf(offer) })}
        </Chip>
      )}
    </div>
  );
}
