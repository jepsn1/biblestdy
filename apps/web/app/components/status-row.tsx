import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

/** Something on its way or in need of a hand: what it is, how long it waits,
 * and what can be done (`children`: `soft` buttons). A `<li>` on a Card. */
export function StatusRow({
  icon: Icon,
  text,
  detail,
  working = false,
  children,
}: {
  icon: LucideIcon;
  text: string;
  detail?: string;
  /** Going on now: the icon breathes. */
  working?: boolean;
  children?: ReactNode;
}) {
  return (
    <li className="relative flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 not-first:before:absolute not-first:before:inset-x-3 not-first:before:top-0 not-first:before:h-px not-first:before:bg-hair not-first:before:content-['']">
      <Icon aria-hidden className={cn("size-5 shrink-0 text-paper-accent", working && "animate-pulse motion-reduce:animate-none")} />
      <span className="flex min-w-0 flex-1 basis-40 flex-col">
        <span className="text-phone font-medium">{text}</span>
        {detail && <span className="text-control text-muted-foreground">{detail}</span>}
      </span>
      {children}
    </li>
  );
}
