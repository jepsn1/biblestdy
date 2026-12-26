import type { Annotation } from "@biblestdy/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { bookLocale, useBookName } from "~/lib/book-name";
import { preloadWhenIdle, useLazyModule } from "~/lib/lazy-module";
import { referenceLabel } from "~/lib/reference-label";
import "../locales/notes-home";
import { marginSheet } from "../reader/margin-sheet-loader";
import { useNoteList } from "./list-context";
import { MarginRow } from "./margin-row";
import { marginPlace } from "./written";

/** A margin note in the lists on Notes. A tap opens the margin sheet on a
 * phone; on a desktop it is edited where it stands. */
export function MarginItem({ margin }: { margin: Annotation }) {
  const { t, i18n } = useTranslation();
  const nameOf = useBookName();
  const { layout, shelves, margins } = useNoteList();
  const [editing, setEditing] = useState(false);
  const sheet = useLazyModule(marginSheet, editing).value;
  useEffect(() => preloadWhenIdle(marginSheet), []);
  const root = useRef<HTMLDivElement>(null);
  const abbr = shelves.abbrOf(margin.translationId);
  const own = abbr === shelves.localizer.abbr;

  /** What is in the field, until it is saved or thrown away: left any other
   * way, it is saved. */
  const pending = useRef<string | null>(null);
  const finish = useRef(margins.finish);
  const row = useRef(margin);
  useEffect(() => {
    finish.current = margins.finish;
    row.current = margin;
  });
  function keep() {
    if (pending.current !== null) finish.current(row.current, pending.current);
    pending.current = null;
  }
  useEffect(() => keep, []);
  useEffect(() => {
    if (!editing) return;
    const onDown = (e: PointerEvent) => {
      if (root.current?.contains(e.target as Node)) return;
      keep();
      setEditing(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [editing]);
  /** Done in the editor: the row has the focus again. */
  function done() {
    pending.current = null;
    setEditing(false);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-margin-row] > button")?.focus({ preventScroll: true }));
  }

  return (
    <div ref={root}>
      {editing && sheet ? (
        <div className="flex flex-col gap-2 p-[12px]">
          <p className="text-control text-muted-foreground tabular-nums">
            {t("margin.heading", { ref: referenceLabel(marginPlace(margin, shelves.localizer), nameOf, bookLocale(i18n.language)) })}
          </p>
          <sheet.AnnotationEditor
            className="w-full max-w-[36rem]"
            text={margin.text ?? ""}
            onText={(text) => (pending.current = text)}
            mark={own ? (margin.mark ?? (margin.startVerse === margin.endVerse ? "circle" : "bracket")) : undefined}
            onMark={(mark) => margins.mark(margin.id, mark)}
            onRemoveText={() => {
              done();
              margins.finish(margin, "");
            }}
            onSave={(text) => {
              done();
              margins.finish(margin, text);
            }}
            onRemove={() => {
              done();
              margins.remove(margin.id);
            }}
            onCancel={done}
            onAsNote={(text) =>
              void margins.asNote(margin, text).then((to) => {
                if (!to) return;
                pending.current = null;
                setEditing(false);
                margins.go(to);
              })
            }
          />
        </div>
      ) : (
        <MarginRow
          margin={margin}
          variant="list"
          localizer={shelves.localizer}
          writtenIn={own ? undefined : abbr}
          onOpen={() => (layout === "phone" ? margins.open(margin.id) : setEditing(true))}
          linked={layout !== "phone"}
        />
      )}
    </div>
  );
}
