import type { AbbrOf } from "@biblestdy/shared/note-place";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { lazyModule, useLazyModule } from "~/lib/lazy-module";
import { pickTranslation } from "~/lib/reading-translation";
import { makeLocalizer, useTranslations, versification, type Localizer } from "../reader/localizer";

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
}

/** Starts both downloads (the route's loader). */
export function preloadShelves() {
  notePlace.preload();
  versification.preload();
}

function storedTranslation(): string | null {
  try {
    return localStorage.getItem("translationId");
  } catch {
    return null;
  }
}

/** null until it is all in. Without the translations list the notes still
 * show, by English numbers. */
export function useShelves(): { shelves: Shelves | null; failed: boolean; retry: () => void } {
  const { i18n } = useTranslation();
  const place = useLazyModule(notePlace);
  const vz = useLazyModule(versification);
  const { data, isError } = useTranslations();
  const translations = data ?? (isError ? NONE : undefined);
  const shelves = useMemo((): Shelves | null => {
    if (!place.value || !vz.value || !translations) return null;
    const reading = pickTranslation(translations, { stored: storedTranslation(), marked: null, uiLanguage: i18n.language }) as
      | (typeof translations)[number]
      | undefined;
    return {
      place: place.value,
      localizer: makeLocalizer(vz.value, translations, reading?.id ?? ""),
      abbrOf: (id) => translations.find((t) => t.id === id)?.abbreviation ?? "",
    };
  }, [place.value, vz.value, translations, i18n.language]);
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
