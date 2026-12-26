import type { NoteRef, ScriptureRef } from "@biblestdy/shared";
import { createContext, type ComponentType } from "react";
import type { Hint, modKey } from "~/components/hint";
import type { Drawer, DrawerContent, DrawerTitle, preloadDrawer } from "~/components/lazy-drawer";
import type { TextField } from "~/components/text-field";
import type { Button } from "~/components/ui/button";
import type { Popover, PopoverContent } from "~/components/ui/popover";
import type { ScrollArea } from "~/components/ui/scroll-area";
import type { spotlightsChip } from "~/lib/shortcuts";
import type { chapterQuery, retryWhenLimited } from "./chapter-cache";
import type { lineRuns } from "./ink-geometry";
import type { PaperTextHandle } from "./paper-bridge";
import type { VersePickerProps } from "./verse-picker";
import type { showVerses } from "~/lib/print-limit";
import type { wordRects } from "./word-rects";

/**
 * The app's overlay components, handed to the editor chunk by the note
 * panel (#160) instead of imported by it: a lazy chunk importing Base UI
 * components splits the reader's first-paint chunks into many small files
 * (+11 KB gz measured). The panel has them loaded already; the verse
 * picker (Dialog/Drawer, not in the first paint) is a lazy chunk of its own.
 */
export type EditorKit = {
  Button: typeof Button;
  TextField: typeof TextField;
  Popover: typeof Popover;
  PopoverContent: typeof PopoverContent;
  VersePicker: ComponentType<VersePickerProps>;
  Hint: typeof Hint;
  modKey: typeof modKey;
  ScrollArea: typeof ScrollArea;
  /** A chip's preview on phones (#281): the reader's code-split drawer. */
  Drawer: typeof Drawer;
  DrawerContent: typeof DrawerContent;
  DrawerTitle: typeof DrawerTitle;
  preloadDrawer: typeof preloadDrawer;
  /** Alt+Enter on a chip (#213) — lib/shortcuts.ts, handed over: the
   * editor chunk importing it re-splits the first-paint chunks. */
  spotlightsChip: typeof spotlightsChip;
  /** What a clipping reads and measures the Bible with (clipping-view), handed
   * over for the same reason. */
  bible: { chapterQuery: typeof chapterQuery; retryWhenLimited: typeof retryWhenLimited; showVerses: typeof showVerses; wordRects: typeof wordRects; lineRuns: typeof lineRuns };
};

/** The chapter open in the reader beside the note (#191): its marks lead
 * the `@` menu. */
export type PagePlace = { translationId: string; book: string; chapter: number };

/** Shows a text reference in the Bible (#210): `ref` its stored
 * (canonical) numbers — the spotlight's key —, `at` where the reading
 * translation has it, `translationId` to read it in another ("Read in
 * WEB"); `toggle`: a second press ends the spotlight (overview rows). */
export type ReadRef = (ref: ScriptureRef, at: ScriptureRef, translationId?: string, toggle?: boolean) => void;

/** What a note's chips can do outside the editor (#160). */
export type RefContextValue = {
  /** "Show in Bible": the reference spotlit in the reader. */
  onRead?: ReadRef;
  /** Phone build: 44px targets, the verse picker and a chip's preview as
   * drawers (#281). */
  mobile: boolean;
  kit: EditorKit;
  /** Absent off the reader (the Notes page): no page marks. */
  page?: PagePlace;
  /** The note: where its writer stopped is kept (note-place.ts). */
  noteId: string;
  /** The note's refs as last saved: where a tagged chip's mark lives (#216). */
  noteRefs?: readonly NoteRef[];
  /** The text's paper hands, once there is a text (null: it's gone). */
  onPaperText?: (text: PaperTextHandle | null) => void;
  /** The editor's markdown as the note's body (opened-body.ts). */
  bodyOf?: (markdown: string) => string;
  /** Photographs a page into this note; absent where that isn't possible. */
  onFromPaper?: () => void;
};

export const ScriptureRefContext = createContext<RefContextValue>(null as unknown as RefContextValue);
