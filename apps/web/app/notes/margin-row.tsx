import type { Annotation } from "@biblestdy/shared";
import { PenLine } from "lucide-react";
import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { bookLocale, useBookName } from "~/lib/book-name";
import { referenceLabel } from "~/lib/reference-label";
import { cn } from "~/lib/utils";
import "../locales/notes-home";
import type { Localizer } from "../reader/localizer";
import { RowDate, RowDetails, rowLook, rowOpens } from "./note-row";
import { openMargin } from "./open-margin";
import { marginPlace } from "./written";

/** One margin note in a list, beside `NoteRow`: its text in the pen's hand and
 * ink, up to three lines, and the words "Margin note"; the caller renders the
 * `<li>`. The whole row opens it where it stands. */
export function MarginRow({
  margin,
  variant,
  localizer,
  writtenIn,
  onLeave,
}: {
  margin: Annotation;
  variant: "list" | "panel";
  /** Verse numbers in the reading translation; null while it loads. */
  localizer: Localizer | null;
  /** The abbreviation of the translation it was written in, if another. */
  writtenIn?: string;
  /** What lies over the text gives way to it. */
  onLeave?: (e: MouseEvent) => void;
}) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const list = variant === "list";
  const { to, onClick } = openMargin(margin);
  return (
    <div data-margin-row={margin.id} className={cn(rowLook(list), list && "@min-[40rem]/note:min-h-0")}>
      <Link
        to={to}
        onClick={(e) => {
          onClick();
          onLeave?.(e);
        }}
        data-no-press=""
        className={cn(rowOpens, "line-clamp-3 italic text-(--note-ink-text)", list && "max-w-[40rem]")}
      >
        {margin.text?.trim()}
      </Link>
      <RowDetails
        list={list}
        details={[
          list && margin.updatedAt && <RowDate iso={margin.updatedAt} />,
          <span className="tabular-nums">{referenceLabel(marginPlace(margin, localizer), nameOf, bookLocale(i18n.language))}</span>,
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
