import { useTranslation } from "react-i18next";
import { SkipLink } from "~/components/skip-link";
import "../locales/notes-home";

/** Past the doors to the notes themselves. */
export function SkipToNotes() {
  const { t } = useTranslation();
  return (
    <SkipLink onSkip={() => document.querySelector<HTMLElement>("[data-notes-list] a, [data-shelf]")?.focus()}>{t("notesHome.skipToNotes")}</SkipLink>
  );
}
