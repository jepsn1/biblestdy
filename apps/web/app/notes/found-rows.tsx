import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Card } from "~/components/card";
import { IndexRow } from "~/components/index-row";
import { bookLocale, useBookName } from "~/lib/book-name";
import { referenceLabel } from "~/lib/reference-label";
import "../locales/notes-home";
import { useNoteList } from "./list-context";
import { passageView } from "./list-view";
import { FROM_FIELD } from "./passage-composer";
import { passageGroups, type Found } from "./passage-list";
import type { Written } from "./written";
import { countWritten } from "./written";
import { WrittenCount } from "./written-count";

/** The places the typed words name, over what else was found: "Romans 8:28 ·
 * 2 written". Enter opens the first. */
export function FoundRows({ found, items }: { found: readonly Found[]; items: readonly Written[] }) {
  const { t } = useTranslation();
  const nameOf = useBookName();
  const { i18n } = useTranslation();
  const { shelves, viewHref, partial } = useNoteList();
  const counted = useMemo(
    () =>
      found.map((f) => {
        if (f.kind === "book") return countWritten(items.filter((w) => shelves.place.shelvesOf(w).includes(f.book)));
        const { on, whole, rest } = passageGroups(items, passageView(f.ref), shelves);
        return f.ref.verse === undefined ? whole.length + rest.length : on.length;
      }),
    [found, items, shelves],
  );
  return (
    <Card as="ul" data-found-places="">
      {found.map((f, i) => {
        const count = counted[i];
        const view = f.kind === "book" ? ({ kind: "book", book: f.book } as const) : passageView(f.ref);
        return (
          <li key={i}>
            <IndexRow
              to={viewHref(view)}
              state={FROM_FIELD}
              name={f.kind === "book" ? nameOf(f.book) : referenceLabel(f.ref, nameOf, bookLocale(i18n.language))}
              detail={partial ? undefined : typeof count === "number" ? t(count ? "notesHome.written" : "notesHome.notWritten", { n: count }) : <WrittenCount {...count} />}
            />
          </li>
        );
      })}
    </Card>
  );
}
