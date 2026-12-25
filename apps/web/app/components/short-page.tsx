import type { ReactNode } from "react";
import { Link } from "react-router";
import { Logo } from "~/components/logo";
import { ScrollArea } from "~/components/ui/scroll-area";
import { cn, focusRing } from "~/lib/utils";

// No @biblestdy/shared here: root.tsx imports this (SPA prerender)

/** The logo, home, in the row where other pages have their way back. */
export function LogoRow() {
  return (
    <div className="flex min-h-12 items-center">
      <Link to="/" className={cn("rounded-chip select-none", focusRing)}>
        <Logo className="text-reading" />
      </Link>
    </div>
  );
}

/** A whole page that is one short message or form. It scrolls when it is taller
 * than the screen (large text, a phone on its side, the keyboard up). */
export function ShortPage({ children }: { children: ReactNode }) {
  return (
    <main className="short-page">
      <ScrollArea className="h-full">
        <div className="short-column">{children}</div>
      </ScrollArea>
    </main>
  );
}
