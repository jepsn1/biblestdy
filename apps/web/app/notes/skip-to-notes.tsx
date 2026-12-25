import { useTranslation } from "react-i18next";
import "../locales/notes-home";

/** Past the doors to the notes themselves: first on the page, seen only with the
 * keyboard's focus on it (as the reader's "Skip to text"). */
export function SkipToNotes() {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => document.querySelector<HTMLElement>("[data-notes-list] a, [data-shelf]")?.focus()}
      className="sr-only rounded-control bg-primary px-3 py-2 text-control font-medium text-primary-foreground shadow-accent focus:not-sr-only focus:fixed focus:top-[calc(0.5rem+var(--safe-top))] focus:left-[calc(0.5rem+var(--safe-left))] focus:z-[60] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {t("notesHome.skipToNotes")}
    </button>
  );
}
