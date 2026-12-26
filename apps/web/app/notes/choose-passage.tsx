import type { Reference, Scheme } from "@biblestdy/shared";
import { BookOpen } from "lucide-react";
import { useEffect, useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Drawer, DrawerContent, DrawerTitle } from "~/components/lazy-drawer";
import { Button } from "~/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "~/components/ui/popover";
import { useIsMobile } from "~/hooks/use-mobile";
import { lazyModule, preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import { cn } from "~/lib/utils";
import "../locales/notes-home";
import { PanelHeader, panelTitleClass } from "../reader/panel-header";

const panel = lazyModule(() => import("../reader/place-panel"));

function PlacePanel(props: ComponentProps<typeof import("../reader/place-panel").PlacePanel>) {
  const { value } = useLazyModule(panel);
  return value ? <value.PlacePanel {...props} /> : null;
}

/** "Choose book and chapter": the reader's own chooser, leading to what is
 * written there. */
export function ChoosePassage({ scheme, hrefOf, className }: { scheme: Scheme; hrefOf: (place: Reference) => string; className?: string }) {
  const { t } = useTranslation();
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  useEffect(() => preloadWhenIdle(panel), []);
  const title = t("notesHome.choosePlace");
  const trigger = (
    <Button variant="ghost" size="touch" data-choose-place="" onPointerDown={panel.preload} className={cn("text-left text-muted-foreground", className)}>
      <BookOpen aria-hidden />
      {title}
    </Button>
  );
  const inside = (
    <PlacePanel book="" chapter={0} scheme={scheme} offerOnChapters={false} startStep="books" focusFilter={!mobile} hrefOf={hrefOf} onDone={() => setOpen(false)} />
  );
  return (
    <Popover open={open && !mobile} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger} aria-haspopup="dialog" />
      {!mobile && (
        <PopoverContent align="end" className="w-[48rem] max-w-[calc(100vw-2rem)] gap-0 p-0">
          <PopoverTitle className="sr-only">{title}</PopoverTitle>
          {inside}
        </PopoverContent>
      )}
      {mobile && (
        <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
          <DrawerContent className="[--drawer-content-max-height:92dvh]">
            <PanelHeader className="pl-[20px]" onClose={() => setOpen(false)} closeLabel={t("place.close")}>
              <DrawerTitle className={panelTitleClass}>{title}</DrawerTitle>
            </PanelHeader>
            {inside}
          </DrawerContent>
        </Drawer>
      )}
    </Popover>
  );
}
