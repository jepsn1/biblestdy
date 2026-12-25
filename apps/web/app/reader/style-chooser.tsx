import { READER_STYLES, type ReaderStyle, type Verse } from "@biblestdy/shared";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Check } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "~/components/ui/dialog";
import { STYLE_CLASS, saveReaderStyle, useReaderStyle } from "~/lib/reader-style";
import { notifyError } from "~/lib/notify";
import { cn } from "~/lib/utils";

/** One-time onboarding (#45): the same verse in each reader style, one tap
 * picks. Pre-selects the style the page behind already shows (#52), so the
 * preview never contradicts the page; Continue accepts. Show, don't tell.
 * A real Dialog since #62: focus trapped inside, background inert, arrow keys
 * move between the cards. Esc = Continue with the selected card (the page
 * already looks like it), so nobody is stuck; outside taps don't dismiss. */
export function StyleChooser({ verse, onDone }: { verse?: Verse; onDone: () => void }) {
  const { t } = useTranslation();
  const active = useReaderStyle();
  const [picked, setPicked] = useState<ReaderStyle>(active);
  const [busy, setBusy] = useState(false);

  async function accept() {
    if (busy) return;
    setBusy(true);
    // Applied locally even if the save fails (the chooser returns next load);
    // the failure is said out loud (#64), with a retry
    const save = () =>
      saveReaderStyle(picked).catch((e: unknown) =>
        notifyError(e, { place: "settings", message: t("notice.styleNotSaved", { value: t(`readerStyle.${picked}`) }), retry: save }),
      );
    await save();
    onDone();
  }

  return (
    <Dialog open disablePointerDismissal onOpenChange={(open) => !open && void accept()}>
      <DialogContent showCloseButton={false} className="sm:max-w-xl">
        <div className="flex flex-col gap-1">
          <DialogTitle>{t("readerStyle.choose")}</DialogTitle>
          <DialogDescription>{t("readerStyle.changeLater")}</DialogDescription>
        </div>
        <RadioGroup
          value={picked}
          onValueChange={(v) => setPicked(v as ReaderStyle)}
          aria-label={t("readerStyle.choose")}
          className="grid gap-[12px] sm:grid-cols-2"
        >
          {READER_STYLES.map((style) => (
            <PreviewCard key={style} style={style} verse={verse} selected={picked === style} />
          ))}
        </RadioGroup>
        <DialogFooter>
          <Button variant="paper" size="touch" disabled={busy} onClick={() => void accept()}>
            {t("readerStyle.continue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A preview card = one radio, in its own style: the chosen one gets a ring in
 * its accent and a check (#62). */
function PreviewCard({
  style,
  verse,
  selected,
}: {
  style: ReaderStyle;
  verse?: Verse;
  selected: boolean;
}) {
  const { t } = useTranslation();
  const nameId = useId();
  return (
    <Radio.Root
      value={style}
      // Named by the style, not the whole preview verse
      aria-labelledby={nameId}
      className={cn(
        STYLE_CLASS[style],
        "relative flex cursor-pointer flex-col gap-2 rounded-card bg-background p-[16px] text-left text-foreground shadow-rest answers-depth focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring forced-colors:border",
        selected ? "ring-2 ring-paper-accent" : "hover:shadow-lift",
      )}
    >
      <span className="flex min-h-6 items-center justify-between gap-2 font-sans text-phone font-medium">
        <span id={nameId}>{t(`readerStyle.${style}`)}</span>
        <Radio.Indicator className="flex size-6 items-center justify-center rounded-full bg-paper-accent text-paper-accent-foreground">
          <Check aria-hidden className="size-4" strokeWidth={2.5} />
        </Radio.Indicator>
      </span>
      {verse && (
        <span className="line-clamp-4 block font-serif text-phone">
          <sup className="mr-1 font-sans text-meta text-muted-foreground">{verse.verse}</sup>
          {verse.text}
        </span>
      )}
    </Radio.Root>
  );
}
