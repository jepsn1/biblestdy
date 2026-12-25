import type { ReactNode } from "react";
import { cn, focusRing } from "~/lib/utils";

/** First on a page: past what comes before the thing itself, for a keyboard.
 * Seen only while it has the focus. */
export function SkipLink({ onSkip, children }: { onSkip: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onSkip}
      className={cn(
        "sr-only rounded-control bg-primary text-control font-medium text-primary-foreground shadow-accent focus:not-sr-only focus:fixed focus:px-3 focus:py-2 focus:top-[calc(0.5rem+var(--safe-top))] focus:left-[calc(0.5rem+var(--safe-left))] focus:z-[60]",
        focusRing,
      )}
    >
      {children}
    </button>
  );
}
