import { useTabPhone } from "../tabs/bar-state";
import { lazyModule, useLazyModule } from "~/lib/lazy-module";

/**
 * The text with a panel beside it (Notes, an open note), in shares the reader
 * can drag: its own chunk, since a phone has only drawers and never fetches
 * it. Wider screens wait for it with the chapter (routes/read.tsx), so nothing
 * is swapped under their eyes.
 */
export const splitPanels = lazyModule(() => import("~/components/ui/resizable"));
export type SplitUi = typeof import("~/components/ui/resizable");

/** A failed download costs the panels beside the text, never the text. */
export function loadSplit(): Promise<unknown> {
  return window.matchMedia("(width < 640px)").matches ? Promise.resolve() : splitPanels.load().catch(() => {});
}

/** Once here it stays, also when the window gets narrow: what it holds would
 * start over. */
export function useSplit(): SplitUi | undefined {
  return useLazyModule(splitPanels, !useTabPhone()).value;
}

/** The same two boxes without it. */
export function PlainGroup({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-0 w-full flex-1 overflow-hidden">{children}</div>;
}
export function PlainPane({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>;
}
