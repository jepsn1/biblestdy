import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import { cn, focusRing } from "~/lib/utils";

/** A group under its serif heading; in a wide `@container` the heading stands
 * in the margin, level with the first line of what it names (a card's first
 * row; `chips`: a row of chips). `flat`: rows without a card stand close under
 * their heading. */
export function TitledGroup({
  title,
  to,
  chips = false,
  flat = false,
  bare = false,
  children,
}: {
  title: ReactNode;
  /** The page the heading stands for. */
  to?: string;
  chips?: boolean;
  flat?: boolean;
  /** The heading is only read out: the page's title says it. */
  bare?: boolean;
  /** Gets the heading's id, to name its list by. */
  children: (headingId: string) => ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("grid grid-cols-1 gap-x-8", !bare && "@min-[60rem]:grid-cols-[11rem_minmax(0,1fr)]", flat || bare ? "gap-y-0" : "gap-y-2.5")}>
      <h2 id={id} className={cn("font-serif text-reading font-medium text-muted-foreground", bare && "sr-only", chips ? "@min-[60rem]:pt-2.5" : "@min-[60rem]:pt-5")}>
        {to === undefined ? (
          title
        ) : (
          <Link to={to} className={cn("relative -mx-1 rounded-sm px-1 underline-offset-4 answers after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-[''] hover:text-foreground hover:underline active:text-foreground", focusRing)}>
            {title}
          </Link>
        )}
      </h2>
      {children(id)}
    </section>
  );
}
