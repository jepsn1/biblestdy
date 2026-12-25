import { Camera } from "lucide-react";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { cn, focusRing } from "~/lib/utils";
import "../locales/note-editor";
import "../locales/notes-home";
import { ScriptureRefContext } from "./ref-context";

/** Desktop toolbar: "From paper", in words beside "+ Verse" (the phones' has
 * no room: note-extras, the More menu, the app's dock bar). */
export function FromPaperTool() {
  const { t } = useTranslation();
  const { onFromPaper } = useContext(ScriptureRefContext);
  if (!onFromPaper) return null;
  return (
    <button
      type="button"
      title={t("noteEditor.photograph")}
      onClick={onFromPaper}
      className={cn(
        "ml-1 inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-control bg-wash-fill px-2.5 text-control font-medium whitespace-nowrap text-foreground answers hover:bg-wash-press pointer-coarse:min-h-[48px]",
        focusRing,
      )}
    >
      <Camera className="size-4 !text-muted-foreground" aria-hidden />
      {t("notesHome.fromPaper")}
    </button>
  );
}
