import type { Anchor } from "@biblestdy/shared";
import type { Localizer } from "../reader/localizer";
import { readHref } from "./verse-resolver";
import { marginPlace } from "./written";

/**
 * To what was marked, in the text: the Bible at its verse, in the translation
 * it was marked in (its words are only there).
 */
export function openInBible(a: Anchor): { to: string; onClick: () => void } {
  return {
    to: readHref(marginPlace(a, null)),
    // As the search does it: the reader opens in this one
    onClick: () => localStorage.setItem("translationId", a.translationId),
  };
}

/** A margin note stands in every translation: the one being read stays, unless
 * the verse isn't in it. */
export function openMarginInBible(a: Anchor, localizer: Localizer | null): { to: string; onClick?: () => void } {
  const here = localizer && localizer.fromTranslation(marginPlace(a, null), a.translationId);
  return here ? { to: readHref(here.ref) } : openInBible(a);
}
