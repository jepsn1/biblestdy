import { ChevronRight } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "~/lib/utils";

/** One line of an index: a name, a detail (how many there are), and on to
 * its page. */
export function IndexRow({
  name,
  detail,
  under = false,
  className,
  ...props
}: Omit<ComponentProps<typeof Link>, "children"> & { name: ReactNode; detail?: ReactNode; /** On a phone the detail stands under the name: a list where it is long. */ under?: boolean }) {
  return (
    <Link {...props} className={cn("group/line row-answers flex min-h-14 items-center gap-x-[12px] rounded-control px-[12px] py-1.5", className)}>
      {/* The detail goes under a name that needs the line (large text) */}
      <span className={cn("flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3", under && "@max-[30rem]:flex-col")}>
        <span className={cn("min-w-0 flex-1 basis-32 font-serif text-lead font-medium break-words hyphens-auto", under && "@max-[30rem]:max-w-full @max-[30rem]:flex-none")}>{name}</span>
        {detail && <span className="shrink-0 max-w-full text-control text-muted-foreground tabular-nums group-active/line:text-foreground">{detail}</span>}
      </span>
      <ChevronRight aria-hidden className="answers relative top-0.5 size-4 shrink-0 text-muted-foreground group-hover/line:text-foreground group-active/line:text-foreground" />
    </Link>
  );
}
