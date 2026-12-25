import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";

/** Loading placeholder for list pages/panels (#64): section title + rows of
 * title/reference lines, the shape of what lands — so nothing jumps. Hidden
 * from screen readers (the heading above is already announced). */
export function ListSkeleton({
  sections = [1, 2, 2],
  className,
}: {
  /** Rows per section. */
  sections?: number[];
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("flex flex-col gap-5", className)} data-testid="list-skeleton">
      {sections.map((rows, i) => (
        <div key={i} className="flex flex-col gap-2 px-2">
          <Skeleton className="h-3 w-24" />
          {Array.from({ length: rows }, (_, r) => (
            <div key={r} className="flex flex-col gap-1.5 py-1">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Names of unlike length, as names are. */
const NAMES = ["w-28", "w-40", "w-24", "w-36", "w-32", "w-44"];

/** The same for a page of lists, on the card they will stand on: `names`, one
 * line each as an IndexRow; or `notes`, a title with its two lines of text.
 * `flat`: without the card, beside an open note. */
export function CardSkeleton({ of = "names", rows = of === "names" ? 6 : 3, flat = false }: { of?: "names" | "notes"; rows?: number; flat?: boolean }) {
  const bar = "max-w-full rounded-chip bg-wash-fill";
  return (
    <div aria-hidden data-testid="list-skeleton" className={cn("flex flex-col", of === "names" && "gap-0.5", flat ? "-mx-[12px]" : "surface-card p-[8px]")}>
      {Array.from({ length: rows }, (_, i) => {
        const name = <Skeleton className={cn(bar, "h-4.5 bg-wash-press", NAMES[i % NAMES.length])} />;
        return of === "names" ? (
          <div key={i} className="flex min-h-14 items-center justify-between gap-x-[12px] px-[12px]">
            {name}
            <Skeleton className={cn(bar, "h-3.5 w-14")} />
          </div>
        ) : (
          <div key={i} className="row-hairline flex flex-col gap-2.5 px-[12px] py-[17px]">
            {name}
            <Skeleton className={cn(bar, "h-3.5 w-[36rem]")} />
            <Skeleton className={cn(bar, "h-3.5 w-[22rem]")} />
          </div>
        );
      })}
    </div>
  );
}
