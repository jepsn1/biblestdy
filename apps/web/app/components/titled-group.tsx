import { useId, type ReactNode } from "react";
import { cn } from "~/lib/utils";

/** A group under its serif heading; in a wide `@container` the heading stands
 * in the margin, level with the first line of what it names (a card's first
 * row; `chips`: a row of chips). `flat`: rows without a card stand close under
 * their heading. */
export function TitledGroup({
  title,
  chips = false,
  flat = false,
  children,
}: {
  title: string;
  chips?: boolean;
  flat?: boolean;
  /** Gets the heading's id, to name its list by. */
  children: (headingId: string) => ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("grid grid-cols-1 gap-x-8 @min-[60rem]:grid-cols-[11rem_minmax(0,1fr)]", flat ? "gap-y-0" : "gap-y-2.5")}>
      <h2 id={id} className={cn("font-serif text-reading font-medium text-muted-foreground", chips ? "@min-[60rem]:pt-2.5" : "@min-[60rem]:pt-5")}>
        {title}
      </h2>
      {children(id)}
    </section>
  );
}
