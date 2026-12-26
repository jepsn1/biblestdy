import { FileText, PenLine } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card } from "~/components/card";
import { StatusRow } from "~/components/status-row";
import { Button } from "~/components/ui/button";
import { bookLocale, useBookName } from "~/lib/book-name";
import { useBoxDrafts, type BoxDraft } from "~/lib/box-drafts";
import { sendMarginDraft, useMarginDrafts, type MarginDraft } from "~/lib/margin-drafts";
import { notifyError, notifyInfo } from "~/lib/notify";
import { referenceLabel } from "~/lib/reference-label";
import { cn } from "~/lib/utils";
import { isTabPhone } from "~/tabs/bar-state";
import "../locales/notes-home";
import type { Localizer } from "../reader/localizer";
import { marginPlace } from "./written";

/** More than this many are counted. */
const MOST = 3;

/** Margin notes the server hasn't got, and words left in a writing box: first
 * on the Notes page, until they are saved. */
export function UnsavedRows({
  localizer,
  onOpen,
  onGo,
}: {
  localizer: Localizer;
  onOpen: (draft: MarginDraft) => void;
  /** To the page whose box holds them. */
  onGo: (page: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const margins = useMarginDrafts().filter((d) => d.failed);
  const unsaved = [...margins, ...useBoxDrafts()].sort((a, b) => b.at - a.at);
  if (!unsaved.length) return null;
  return (
    <section aria-labelledby={id} data-unsaved="">
      <h2 id={id} className="sr-only">
        {t("notesHome.unsaved")}
      </h2>
      <Card as="ul">
        {unsaved
          .slice(0, MOST)
          .map((d) =>
            "page" in d ? <InBox key={d.page} draft={d} onGo={() => onGo(d.page)} /> : <Unsaved key={d.id} draft={d} localizer={localizer} onOpen={() => onOpen(d)} />,
          )}
      </Card>
      {unsaved.length > MOST && <p className="px-[20px] pt-2.5 text-control text-muted-foreground">{t("notesHome.moreUnsaved", { count: unsaved.length - MOST })}</p>}
    </section>
  );
}

function Unsaved({ draft, localizer, onOpen }: { draft: MarginDraft; localizer: Localizer; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const [busy, setBusy] = useState(false);
  async function retry() {
    setBusy(true);
    try {
      await sendMarginDraft(draft.id);
      notifyInfo(t("margin.saved"));
    } catch (e) {
      notifyError(e, { message: t(isTabPhone() ? "margin.unsavedPhone" : "margin.unsaved") });
    }
    setBusy(false);
  }
  return (
    <StatusRow
      icon={PenLine}
      text={`${t("notesHome.unsaved")} · ${referenceLabel(marginPlace(draft, localizer), nameOf, bookLocale(i18n.language))}`}
      detail={<span className="line-clamp-2 font-serif break-words italic">{draft.text ?? t("notesHome.penMark")}</span>}
      working={busy}
    >
      <span className="flex flex-wrap gap-2">
        <Button variant="soft" size="touch" disabled={busy} onClick={() => void retry()}>
          {t("note.retry")}
        </Button>
        <Button variant="ghost" size="touch" onClick={onOpen}>
          {t("notesHome.open")}
        </Button>
      </span>
    </StatusRow>
  );
}

function InBox({ draft, onGo }: { draft: BoxDraft; onGo: () => void }) {
  const { t } = useTranslation();
  return (
    <StatusRow
      icon={draft.margin ? PenLine : FileText}
      text={`${t("notesHome.unsaved")} · ${draft.label}`}
      detail={<span className={cn("line-clamp-2 font-serif break-words whitespace-pre-line", draft.margin && "italic")}>{draft.text}</span>}
    >
      <Button variant="soft" size="touch" onClick={onGo}>
        {t("notesHome.open")}
      </Button>
    </StatusRow>
  );
}
