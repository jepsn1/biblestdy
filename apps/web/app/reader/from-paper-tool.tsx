import { Camera } from "lucide-react";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import "../locales/note-editor";
import "../locales/notes-home";
import { ScriptureRefContext } from "./ref-context";

/** Desktop toolbar: "From paper", in words beside "Insert verse" (the phones' has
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
      className="note-tool row-answers"
    >
      <Camera aria-hidden />
      {t("notesHome.fromPaper")}
    </button>
  );
}
