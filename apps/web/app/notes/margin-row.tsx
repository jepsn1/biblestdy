import type { Annotation } from "@biblestdy/shared";
import { PenLine } from "lucide-react";
import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { bookLocale, useBookName } from "~/lib/book-name";
import { useMarginDrafts } from "~/lib/margin-drafts";
import { referenceLabel } from "~/lib/reference-label";
import { cn, focusRing } from "~/lib/utils";
import "../locales/notes-home";
import type { Localizer } from "../reader/localizer";
import { RowDate, RowDetails, rowLook, rowOpens } from "./note-row";
import { openInBible } from "./open-in-bible";
import { marginPlace } from "./written";

/** One margin note in a list, beside `NoteRow`: its text in the pen's hand and
 * ink, up to three lines, and the words "Margin note"; the caller renders the
 * `<li>`. The whole row opens it. */
export function MarginRow({
  margin,
  variant,
  localizer,
  writtenIn,
  onOpen,
  linked,
  onLeave,
}: {
  margin: Annotation;
  variant: "list" | "panel";
  /** Verse numbers in the reading translation; null while it loads. */
  localizer: Localizer | null;
  /** The abbreviation of the translation it was written in, if another. */
  writtenIn?: string;
  /** Opens it in place; without it the row leads to its verse. */
  onOpen?: () => void;
  /** The verse is a link of its own. */
  linked?: boolean;
  /** What lies over the text gives way to it. */
  onLeave?: (e: MouseEvent) => void;
}) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const list = variant === "list";
  const unsaved = useMarginDrafts().some((d) => d.id === margin.id && d.failed);
  const { to, onClick } = openInBible(margin);
  const look = cn(rowOpens, "line-clamp-3 italic text-(--note-ink-text)", list && "max-w-[40rem]");
  const place = referenceLabel(marginPlace(margin, localizer), nameOf, bookLocale(i18n.language));
  return (
    <div data-margin-row={margin.id} className={cn(rowLook(list), list && "@min-[40rem]/note:min-h-0")}>
      {onOpen ? (
        <button type="button" onClick={onOpen} data-no-press="" className={look}>
          {margin.text?.trim()}
        </button>
      ) : (
        <Link
          to={to}
          onClick={(e) => {
            onClick();
            onLeave?.(e);
          }}
          data-no-press=""
          className={look}
        >
          {margin.text?.trim()}
        </Link>
      )}
      <RowDetails
        list={list}
        details={[
          unsaved && <span className="font-medium text-foreground">{t("notesHome.unsaved")}</span>,
          list && margin.updatedAt && <RowDate iso={margin.updatedAt} />,
          linked ? (
            <Link to={to} onClick={onClick} className={cn("relative z-10 rounded-sm tabular-nums underline-offset-4 hover:text-foreground hover:underline", focusRing)}>
              <span className="sr-only">{t("notesHome.readVerse")} </span>
              {place}
            </Link>
          ) : (
            <span className="tabular-nums">{place}</span>
          ),
          <span className="inline-flex items-center gap-1.5">
            <PenLine aria-hidden className="size-4" />
            {t("notesHome.marginNote")}
          </span>,
          writtenIn && (
            <span>
              <span className="sr-only">{t("notesHome.writtenIn", { abbr: "" })}</span>
              {writtenIn}
            </span>
          ),
        ]}
      />
    </div>
  );
}
