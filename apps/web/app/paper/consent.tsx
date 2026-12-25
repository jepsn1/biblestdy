import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { cn, focusRing } from "~/lib/utils";
import { FORM, SheetTitle } from "./sheet-parts";

/** Asked once, before any photo leaves the device. `old`: the server asks for
 * another wording than this one, so there is nothing to say yes to here. */
export function Consent({ old, onYes, onNo }: { old: boolean; onYes: () => Promise<void>; onNo: () => void }) {
  const { t } = useTranslation();
  const [state, setState] = useState<"idle" | "sending" | "failed">("idle");
  const words = useId();
  async function yes() {
    if (state === "sending") return;
    setState("sending");
    try {
      await onYes();
    } catch (e) {
      console.error("[paper consent]", e);
      setState("failed");
    }
  }
  return (
    <ScrollArea {...FORM}>
      <div className="flex flex-col gap-6 px-[20px] pt-2 pb-[max(1.25rem,var(--corner-bottom))] md:px-[24px] md:pb-[24px]">
        <div className="flex flex-col gap-3">
          <SheetTitle>{t("paper.consent.title")}</SheetTitle>
          <div id={words} className="flex flex-col gap-3 text-reading text-pretty">
            <p>{t("paper.consent.sent")}</p>
            <p>{t("paper.consent.kept")}</p>
            <p>{t("paper.consent.why")}</p>
          </div>
        </div>
        {/* A new tab: the photo just chosen waits here */}
        <a
          href="/privacy#paper"
          target="_blank"
          rel="noreferrer"
          className={cn("-my-3 inline-flex min-h-[48px] items-center self-start rounded-chip text-phone text-muted-foreground underline underline-offset-4 answers hover:text-foreground active:text-foreground", focusRing)}
        >
          {t("paper.consent.more")}
        </a>
        {old && (
          <p role="alert" className="text-phone">
            {t("paper.consent.old")}
          </p>
        )}
        <div className="flex flex-col gap-3">
          {old ? (
            <Button variant="paper" size="xl" onClick={() => window.location.reload()}>
              {t("paper.consent.reload")}
            </Button>
          ) : (
            <Button variant="paper" size="xl" aria-describedby={words} aria-disabled={state === "sending"} onClick={() => void yes()}>
              {t("paper.consent.yes")}
            </Button>
          )}
          <Button variant="soft" size="xl" onClick={onNo}>
            {t("paper.consent.no")}
          </Button>
        </div>
        {state === "failed" && (
          <p role="alert" className="text-phone text-destructive">
            {t("paper.consent.failed")}
          </p>
        )}
      </div>
    </ScrollArea>
  );
}
