import type { ReactNode } from "react";
import { Link } from "react-router";
import { Logo } from "~/components/logo";
import { ScrollArea, ScrollContent } from "~/components/ui/scroll-area";
import { cn, focusRing } from "~/lib/utils";

/** A page of long text about the app: the way back and the logo, then its
 * title, then parts 40 apart, and the way back once more where the text ends. */
export function ProsePage({ back, title, children }: { back: ReactNode; title: ReactNode; children: ReactNode }) {
  return (
    <main className="short-page">
      <ScrollArea className="h-full">
        <ScrollContent className="prose-column">
          <div className="flex flex-wrap items-center justify-between gap-x-6">
            {back}
            <Link to="/" className={cn("rounded-chip select-none", focusRing)}>
              <Logo className="text-reading" />
            </Link>
          </div>
          <div className="mt-1">{title}</div>
          <div className="mt-10 mb-8 flex flex-col gap-10">{children}</div>
          {back}
        </ScrollContent>
      </ScrollArea>
    </main>
  );
}
