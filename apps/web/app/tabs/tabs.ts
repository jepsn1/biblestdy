/**
 * The four places of the phone's bottom row (docs/phone-tabs-spec.md) and which
 * address belongs to which. No @biblestdy/shared here: root.tsx imports this
 * (SPA prerender).
 */
export type Tab = "read" | "notes" | "settings" | "search";

/** Each tab's first page. Read has none: it is the place last read. */
export const TAB_ROOT = { notes: "/notes", settings: "/settings", search: "/search" } as const;

/** The place an address belongs to; null = a page without the row (landing,
 * sign-in, not found). Privacy and copyright are Settings' only when opened
 * from there (tab-history.ts `placeOf`). */
export function tabOf(pathname: string): Tab | null {
  const m = /^\/(?:(read)\/[^/]+(?:\/[^/]+)?|(notes)(?:\/[^/]+)?|(settings|search)|privacy|copyright)\/?$/.exec(pathname);
  return m && ((m[1] ?? m[2] ?? m[3] ?? "settings") as Tab);
}

/** Text about the app: reached from Settings, but also from elsewhere. */
export const isAbout = (pathname: string) => /^\/[pc]/.test(pathname);

/** A note's own page; Recently deleted is a list. */
export function isOpenNote(pathname: string): boolean {
  return /^\/notes\/(?!deleted\/?$)[^/]+/.test(pathname);
}

/** Where Read opens when nothing better is remembered: the page last read (the
 * reader's `lastRead`, as the launch page), else the default chapter. */
export function lastReadPage(stored: string | null): string {
  return /^[A-Z0-9]{3}\/\d+(\?p=\d+)?$/.test(stored ?? "") ? `/read/${stored}` : "/read/JHN/3";
}
