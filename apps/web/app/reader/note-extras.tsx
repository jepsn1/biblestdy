import { Camera, Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import "../locales/note-editor";
import "../locales/notes-home";

/**
 * What stands around an open note's text besides the text: a chunk of its
 * own, fetched with the note, so it costs the reader's first paint nothing.
 */
export { AboutPicker, AboutRow } from "../notes/about-row";

/** After the first save of a visit; it stays (a failed save says so in the
 * note's notice line). */
export function SavedMark() {
  const { t } = useTranslation();
  return (
    <span className="flex shrink-0 items-center gap-1 text-control text-muted-foreground">
      <Check aria-hidden className="size-4" />
      {t("noteEditor.saved")}
    </span>
  );
}

/** Phones: under the text while not writing. */
export function FromPaperButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <Button variant="outline" size="touch" aria-label={t("noteEditor.photograph")} onClick={onClick}>
      <Camera aria-hidden />
      {t("notesHome.fromPaper")}
    </Button>
  );
}
