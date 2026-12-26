import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { useSwipeBack } from "~/lib/swipe-back";
import { cn, focusRing } from "~/lib/utils";

/** "‹ 3 Mos 14", "‹ Notes": the way back, named by where it goes. A page
 * (`to`), or a step back within this one (`onBack`). The app's swipe from the
 * left edge presses it. */
export function BackLink({
  to,
  onBack,
  before,
  swipe = true,
  children,
}: ({ to: string; onBack?: undefined } | { to?: undefined; onBack: () => void }) & { /** Read out before the name. */ before?: string; /** False: a step in a form, no page to swipe away. */ swipe?: boolean; children: ReactNode }) {
  useSwipeBack(swipe);
  const className = cn(
    "-ml-2 inline-flex min-h-12 max-w-full items-center gap-1 self-start rounded-control pr-3 pl-0 text-phone font-medium text-muted-foreground answers hover:bg-wash hover:text-foreground active:bg-wash-press active:text-foreground",
    focusRing,
  );
  const inside = (
    <>
      <ChevronLeft aria-hidden className="size-5 shrink-0" />
      {before && <span className="sr-only">{before} </span>}
      <span className={onBack ? "py-1 text-left" : "truncate"}>{children}</span>
    </>
  );
  return to === undefined ? (
    <button type="button" data-swipe-back={swipe ? "" : undefined} onClick={onBack} className={className}>
      {inside}
    </button>
  ) : (
    <Link to={to} data-swipe-back="" className={className}>
      {inside}
    </Link>
  );
}

/** The page's name, 32px (`grand`: 44). Takes focus when the list changes
 * page under a reader who followed a link. */
export function PageTitle({ children, grand = false, count }: { children: ReactNode; grand?: boolean; /** A count, or one line of text. */ count?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h1
        tabIndex={-1}
        data-list-title=""
        className={cn("font-serif font-medium break-words hyphens-auto outline-none", grand ? "text-hero" : "text-display")}
      >
        {children}
      </h1>
      {count && <p className="text-phone text-muted-foreground tabular-nums">{count}</p>}
    </div>
  );
}
