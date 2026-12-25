import type { Scheme } from "@biblestdy/shared";
import { Ellipsis } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Drawer, DrawerContent } from "~/components/lazy-drawer";
import { Button } from "~/components/ui/button";
import { lazyModule, preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import { postNotice } from "~/lib/notices";
import { snapshotCompareTarget } from "./compare-target";
import { openCompare } from "./dialog-events";
import { useHoldNav } from "./nav-hold";

/** What the drawer holds: its own chunk, out of the first paint. */
const sheet = lazyModule(() => import("./chapter-sheet"));

export type ChapterMenuProps = {
  book: string;
  chapter: number;
  scheme: Scheme;
  /** More than one translation to compare. */
  canCompare: boolean;
  onOpenNotes: () => void;
  marginNotes: boolean;
  onToggleMarginNotes: () => void;
};

/** "…" at the right of a phone's top row: This chapter, a drawer with what
 * belongs to the chapter being read (chapter-sheet.tsx). */
export function ChapterMenu({ canCompare, onOpenNotes, ...chapter }: ChapterMenuProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  useHoldNav(open);
  const button = useRef<HTMLButtonElement>(null);
  /** Compare opens once this has closed and given the focus back. */
  const compareNext = useRef(false);

  useEffect(() => preloadWhenIdle(sheet), []);
  const { value: ui, error, retry } = useLazyModule(sheet, open);
  // The chunk didn't come: say so; the next tap tries again
  useEffect(() => {
    if (!open || !error) return;
    setOpen(false);
    retry();
    postNotice("page", { kind: "error", message: t("common.loadFailed") });
  }, [open, error, retry, t]);

  return (
    <>
      <Button
        ref={button}
        variant="ghost"
        aria-label={t("chapterMenu.title")}
        aria-haspopup="dialog"
        data-chapter-menu=""
        onPointerDown={() => {
          sheet.preload();
          snapshotCompareTarget(); // before the focus leaves the text (#167)
        }}
        onClick={() => setOpen(true)}
      >
        <Ellipsis aria-hidden />
      </Button>
      <Drawer
        open={open && !!ui}
        onOpenChange={setOpen}
        onOpenChangeComplete={(isOpen) => {
          if (isOpen || !compareNext.current) return;
          compareNext.current = false;
          openCompare({ returnTo: button.current });
        }}
        showSwipeHandle
      >
        {/* Never the whole screen: the text behind it shows a new text size */}
        <DrawerContent className="bg-page [--drawer-content-max-height:78dvh]">
          {ui && (
            <ui.ChapterSheet
              {...chapter}
              onClose={() => setOpen(false)}
              onOpenNotes={() => {
                setOpen(false);
                onOpenNotes();
              }}
              onCompare={
                canCompare
                  ? () => {
                      compareNext.current = true;
                      setOpen(false);
                    }
                  : undefined
              }
            />
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
