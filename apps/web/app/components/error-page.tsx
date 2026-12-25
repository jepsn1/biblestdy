import { useEffect, useRef } from "react";
import { LogoRow, ShortPage } from "~/components/short-page";

// No @biblestdy/shared here (not even via reader/chapter-nav): root.tsx
// imports this, and root is also evaluated at build/dev time (SPA prerender)

/**
 * The quiet message for a page that can't be shown (not found, offline,
 * an error): type only, always with a way back (`children` are the
 * buttons). The heading takes focus when it appears, so a screen reader
 * hears what happened instead of silence after a navigation.
 */
export function ErrorMessage({ title, message, children }: { title: string; message: string; children?: React.ReactNode }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [title]);
  return (
    <>
      <h1 ref={headingRef} tabIndex={-1} className="mt-1 font-serif text-display font-medium text-balance break-words outline-none">
        {title}
      </h1>
      <p className="mt-1 font-serif text-reading text-pretty break-words text-muted-foreground">{message}</p>
      {children && <div className="short-actions">{children}</div>}
    </>
  );
}

/** A whole page around ErrorMessage, for errors outside the reader: the
 * logo (home) on top, as on sign-in, so it still reads as ours. */
export function ErrorScreen(props: React.ComponentProps<typeof ErrorMessage>) {
  return (
    <ShortPage>
      <LogoRow />
      <ErrorMessage {...props} />
    </ShortPage>
  );
}
