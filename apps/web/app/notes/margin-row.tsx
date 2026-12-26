import type { Annotation } from "@biblestdy/shared";
import { PenLine } from "lucide-react";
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
}: {
  margin: Annotation;
  variant: "list" | "panel";
  /** Verse numbers in the reading translation; null while it loads. */
  localizer: Localizer | null;
  /** The abbreviation of the translation it was written in, if another. */
  writtenIn?: string;
}) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const list = variant === "list";
  return (
    <div data-margin-row={margin.id} className={rowLook(list)}>
      <Link {...openMargin(margin)} data-no-press="" className={cn(rowOpens, "line-clamp-3 italic text-(--note-ink-text)", list && "max-w-[40rem]")}>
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
          writtenIn && <span>{t("notesHome.writtenIn", { abbr: writtenIn })}</span>,
        ]}
      />
    </div>
  );
}
