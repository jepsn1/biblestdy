import { useTranslation } from "react-i18next";
import type { Tag } from "@biblestdy/shared";
import { X } from "lucide-react";
import { useRef, useState } from "react";
import { Chip } from "~/components/chip";
import { UndoInPlace } from "~/components/undo-in-place";
import { Link } from "react-router";
import { cn, focusField, focusRing } from "~/lib/utils";

/** A topic and its cross: two halves of one shape, each with its own fill, so
 * a tint under the pointer replaces it. */
const HALF = "answers inline-flex min-h-[32px] items-center bg-wash-fill text-control font-medium hover:bg-wash-press active:bg-wash-down pointer-coarse:min-h-[48px]";

/**
 * A note's topics + inline add box (issue #10); nothing while it has none. A
 * chip links to its topic page and carries an ×. Enter adds, empty input blurs away.
 * A removed chip becomes "Removed · Undo" in its own place (#257) until
 * its time is up; Undo adds the topic back by name.
 */
export function TagChips({
  tags,
  label,
  adding,
  onAdding,
  onAdd,
  onRemove,
}: {
  tags: Tag[];
  /** Names the group to a screen reader. */
  label: string;
  /** A new one is being typed. */
  adding: boolean;
  onAdding: (on: boolean) => void;
  onAdd: (name: string) => void;
  /** Resolves true when removed (then the chip offers Undo in place). */
  onRemove: (tag: Tag) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState("");
  /** Removed chips, where they were: index in the list at removal. */
  const [gone, setGone] = useState<{ tag: Tag; at: number; focus: boolean }[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  async function remove(tag: Tag, at: number, focus: boolean) {
    if (!(await onRemove(tag))) return;
    setGone((g) => [...g.filter((x) => x.tag.id !== tag.id), { tag, at, focus }]);
  }
  function drop(id: string, hadFocus: boolean) {
    setGone((g) => g.filter((x) => x.tag.id !== id));
    // Focus was on its Undo: on to the next chip, else "+ add"
    if (hadFocus) {
      requestAnimationFrame(() => {
        const next = rootRef.current?.querySelector<HTMLElement>("[data-tag-chip] a, [data-tag-add]");
        next?.focus({ preventScroll: true });
      });
    }
  }
  // The live list with the removed chips back in their places
  const shown: ({ kind: "tag"; tag: Tag } | { kind: "gone"; tag: Tag; focus: boolean })[] = tags
    .filter((tg) => !gone.some((g) => g.tag.id === tg.id))
    .map((tag) => ({ kind: "tag" as const, tag }));
  for (const g of [...gone].sort((a, b) => a.at - b.at)) {
    if (tags.some((tg) => tg.id === g.tag.id)) continue; // already back
    shown.splice(Math.min(g.at, shown.length), 0, { kind: "gone", tag: g.tag, focus: g.focus });
  }

  function submit() {
    const name = draft.trim();
    if (name) onAdd(name);
    setDraft("");
    onAdding(false);
  }

  // Only when used: a note without topics has none of this
  if (!shown.length && !adding) return null;
  return (
    <div ref={rootRef} role="group" aria-label={label} className="flex min-w-0 flex-wrap items-center gap-2">
      {shown.map((item, i) => {
        const tg = item.tag;
        if (item.kind === "gone")
          return (
            <UndoInPlace
              key={tg.id}
              label={t("notice.removed")}
              said={t("notice.tagRemoved", { name: tg.name })}
              focus={item.focus}
              className="py-0.5 text-control"
              onUndo={() => {
                setGone((g) => g.filter((x) => x.tag.id !== tg.id));
                onAdd(tg.name);
              }}
              onGone={(hadFocus) => drop(tg.id, hadFocus)}
            />
          );
        return (
        <span
          key={tg.id}
          data-tag-chip=""
          className="inline-flex max-w-full items-stretch"
        >
          <Link
            to={`/notes?topic=${encodeURIComponent(tg.name)}`}
            title={t("tags.openTopic")}
            className={cn(HALF, "min-w-0 rounded-l-full pr-1 pl-3 break-words pointer-coarse:pl-4", focusRing)}
          >
            {tg.name}
          </Link>
          <button
            type="button"
            aria-label={t("tags.remove", { name: tg.name })}
            onClick={(e) => void remove(tg, i, e.currentTarget === document.activeElement)}
            className={cn(
              HALF,
              "w-8 shrink-0 justify-center rounded-r-full text-muted-foreground hover:text-destructive pointer-coarse:w-[48px]",
              focusRing,
            )}
          >
            <X className="size-3.5" />
          </button>
        </span>
        );
      })}
      {adding ? (
        <input
          // eslint-disable-next-line jsx-a11y/no-autofocus -- revealed by the user's "add tag" click; focus follows
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={submit}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== "Escape") return;
            // The field goes: on to "+ Add topic", or with no topics the line over it
            const end = e.currentTarget.closest("[data-tour]");
            if (e.key === "Enter") submit();
            else {
              setDraft("");
              onAdding(false);
            }
            requestAnimationFrame(() => (end?.querySelector<HTMLElement>("[data-tag-add]") ?? end?.querySelector<HTMLElement>("[data-add-verse]"))?.focus({ preventScroll: true }));
          }}
          placeholder={t("tags.placeholder")}
          aria-label={t("tags.inputLabel")}
          className={cn(
            "min-h-[32px] w-36 rounded-full bg-wash px-3 text-control pointer-coarse:min-h-[48px] pointer-coarse:px-4",
            "focus-visible:bg-raised",
            focusField,
          )}
        />
      ) : (
        <Chip data-tag-add="" onClick={() => onAdding(true)} className="min-h-[32px] min-w-0 px-3 text-control pointer-coarse:min-h-[48px] pointer-coarse:px-4">
          {t("tags.add")}
        </Chip>
      )}
    </div>
  );
}
