import type { AbbrOf } from "@biblestdy/shared/note-place";
import type { Scheme } from "@biblestdy/shared";
import { useMemo } from "react";
import { lazyModule, useLazyModule } from "~/lib/lazy-module";
import { makeLocalizer, useTranslations, versification, type Localizer } from "../reader/localizer";
import { useReadingTranslation } from "./add-reference";

/** Where notes stand (packages/shared/note-place): lazy, as the verse map it
 * needs is. */
const notePlace = lazyModule(() => import("@biblestdy/shared/note-place"));

/** Everything the Notes list needs to put notes under books and chapters, in
 * the reading translation's numbering. */
export interface Shelves {
  place: typeof import("@biblestdy/shared/note-place");
  /** The reading translation's numbers. */
  localizer: Localizer;
  abbrOf: AbbrOf;
  /** How the reading translation counts chapters. */
  scheme: Scheme;
  /** How many verses a chapter has in it. */
  verses: (book: string, chapter: number) => number;
}

/** Starts both downloads (the route's loader). */
export function preloadShelves() {
  notePlace.preload();
  versification.preload();
}

/** null until it is all in. Without the translations list the notes still
 * show, by English numbers. */
export function useShelves(): { shelves: Shelves | null; failed: boolean; retry: () => void } {
  const place = useLazyModule(notePlace);
  const vz = useLazyModule(versification);
  const { data, isError } = useTranslations();
  const translations = data ?? (isError ? NONE : undefined);
  // The one the reader opens in and the open note quotes
  const { id: readingId, failed: unknown } = useReadingTranslation();
  const shelves = useMemo((): Shelves | null => {
    if (!place.value || !vz.value || !translations || (!readingId && !unknown)) return null;
    const { numberingOf, verseCount } = vz.value;
    const localizer = makeLocalizer(vz.value, translations, readingId ?? "");
    return {
      place: place.value,
      localizer,
      scheme: numberingOf(localizer.abbr).scheme,
      verses: (book, chapter) => verseCount(book, chapter, localizer.abbr),
      abbrOf: (id) => translations.find((t) => t.id === id)?.abbreviation ?? "",
    };
  }, [place.value, vz.value, translations, readingId, unknown]);
  return {
    shelves,
    failed: !!(place.error || vz.error),
    retry: () => {
      if (place.error) place.retry();
      if (vz.error) vz.retry();
    },
  };
}

const NONE: NonNullable<ReturnType<typeof useTranslations>["data"]> = [];
