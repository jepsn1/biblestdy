import { lazyModule } from "~/lib/lazy-module";

/** The margin sheet's rows, the bracket's touch strips and the desktop
 * editor: their own chunk. The field itself is in chapter-text (iOS raises
 * the keyboard only for a field that takes the focus inside the tap). */
export const marginSheet = lazyModule(() => import("./margin-sheet"));

/** What the server takes (annotation.dto.ts MAX_INLINE). */
export const MARGIN_MAX = 500;
