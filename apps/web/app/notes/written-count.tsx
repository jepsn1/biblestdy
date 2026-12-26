import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import "../locales/notes-home";
import type { Counts } from "./written";

/** "2 notes · 5 margin notes", each only when there are any. */
export function WrittenCount({ notes, margins }: Counts) {
  const { t } = useTranslation();
  const parts = [(notes > 0 || margins === 0) && t("notesHome.count", { count: notes }), margins > 0 && t("notesHome.margins", { count: margins })].filter(Boolean);
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && " · "}
      <span className="whitespace-nowrap">{part}</span>
    </Fragment>
  ));
}
