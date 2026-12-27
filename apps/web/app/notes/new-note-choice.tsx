import type { NoteAbout } from "@biblestdy/shared";
import { ScanText, PenLine } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Drawer, DrawerContent, DrawerTitle } from "~/components/lazy-drawer";
import { Button } from "~/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "~/components/ui/dialog";
import { useIsMobile } from "~/hooks/use-mobile";
import { useBookName } from "~/lib/book-name";
import { useStartPaper } from "./use-start-paper";

export interface NewNoteChoiceProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The book it will stand under, named above the two doors; null = none. */
  about: NoteAbout | null;
  /** "Write a note": the caller creates it with `about` and opens it. "From
   * paper" opens the paper sheet itself. */
  onWrite: () => void;
}

/** Write, or scan a paper note? A drawer on phones, a dialog on desktop. Only where
 * paper is offered (usePaperOffered); elsewhere callers go straight to
 * writing. */
export function NewNoteChoice({ open, onOpenChange, about, onWrite }: NewNoteChoiceProps) {
  const { t } = useTranslation();
  const mobile = useIsMobile();
  const nameOf = useBookName();
  const start = useStartPaper();
  const title = t("notesHome.newNote");

  const doors = (
    <div className="flex flex-col gap-3">
      <p className="mb-3 text-phone text-pretty text-muted-foreground">{about ? t("notesHome.under", { book: nameOf(about.book) }) : t("notesHome.chooseHow")}</p>
      <Button
        variant="paper"
        size="door"
        onClick={() => {
          onOpenChange(false);
          onWrite();
        }}
      >
        <PenLine aria-hidden />
        <Door title={t("notesHome.write")} />
      </Button>
      <Button
        variant="soft"
        size="door"
        onClick={() => {
          onOpenChange(false);
          start(about);
        }}
      >
        <ScanText aria-hidden />
        <Door title={t("notesHome.slab")}>{t("notesHome.slabSub")}</Door>
      </Button>
    </div>
  );

  return mobile ? (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent showCloseButton aria-describedby={undefined}>
        <div className="flex flex-col gap-1 px-[20px] pt-[12px] pb-[20px]">
          <DrawerTitle className="pr-[40px]">{title}</DrawerTitle>
          {doors}
        </div>
      </DrawerContent>
    </Drawer>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="flex flex-col gap-1">
          <DialogTitle>{title}</DialogTitle>
          {doors}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Door({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="font-semibold">{title}</span>
      {children && <span className="text-phone font-normal">{children}</span>}
    </span>
  );
}
