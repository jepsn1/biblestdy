import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { cn, focusRing } from "~/lib/utils";
import { SheetTitle } from "./sheet-parts";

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
    <ScrollArea className="min-h-0 flex-1">
      <div className="mx-auto flex max-w-[34rem] flex-col gap-6 px-5 py-6 md:py-12">
        <SheetTitle>{t("paper.consent.title")}</SheetTitle>
        <div id={words} className="flex flex-col gap-4 text-reading text-pretty">
          <p>{t("paper.consent.sent")}</p>
          <p>{t("paper.consent.kept")}</p>
          <p>{t("paper.consent.why")}</p>
        </div>
        {/* A new tab: the photo just chosen waits here */}
        <a
          href="/privacy#paper"
          target="_blank"
          rel="noreferrer"
          className={cn("inline-flex min-h-[48px] items-center self-start rounded-md text-phone underline underline-offset-4 hover:decoration-2", focusRing)}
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
          <Button variant="outline" size="xl" onClick={onNo}>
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
