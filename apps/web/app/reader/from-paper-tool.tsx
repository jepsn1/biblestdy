import { ScanText } from "lucide-react";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import "../locales/note-editor";
import "../locales/notes-home";
import { ScriptureRefContext } from "./ref-context";

/** Desktop toolbar: "Scan paper note", in words beside "Insert verse" (the phones' has
 * no room: note-extras, the More menu, the app's dock bar). */
export function FromPaperTool() {
  const { t } = useTranslation();
  const { onFromPaper } = useContext(ScriptureRefContext);
  if (!onFromPaper) return null;
  return (
    <button
      type="button"
      title={t("noteEditor.scan")}
      // The caret stays where it is: you write on while the phone scans
      onMouseDown={(e) => e.preventDefault()}
      onClick={onFromPaper}
      className="note-tool row-answers"
    >
      <ScanText aria-hidden />
      {t("notesHome.slab")}
    </button>
  );
}
