import { HIGHLIGHT_COLORS, HIGHLIGHT_LABEL_MAX, type HighlightColor } from "@biblestdy/shared";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { cleanLabels, saveHighlightLabels, upFirst, useHighlightLabels } from "~/lib/highlight-labels";
import { notifyError } from "~/lib/notify";
import { HIGHLIGHT_SWATCH } from "./highlight-colors";

/** The key's rows as fields: each colour's swatch and its name to type.
 * Enter saves, Esc cancels; an empty field = the colour's own name again. */
export function NamesForm({ titleId, onDone }: { titleId: string; onDone: (saved: boolean) => void }) {
  const { t } = useTranslation();
  const ids = useId();
  const saved = useHighlightLabels();
  const [draft, setDraft] = useState<Partial<Record<HighlightColor, string>>>(() => ({ ...saved }));
  const busy = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const form = formRef.current;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // not the reader's Esc (puts a tool down)
      e.stopPropagation(); // nor the gutter key's (puts the key away)
      done.current(false);
    };
    form?.addEventListener("keydown", onKey);
    return () => form?.removeEventListener("keydown", onKey);
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    busy.current = true;
    const next = cleanLabels(draft);
    const save = () =>
      saveHighlightLabels(next).catch((err: unknown) => notifyError(err, { retry: save }));
    void save().finally(() => (busy.current = false));
    onDone(true); // the names show at once; a failed save says so and reverts
  }

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      className="flex flex-col gap-1.5"
    >
      <div className="px-2 pt-1">
        <p id={titleId} className="font-medium">
          {t("colorNames.title")}
        </p>
        <p id={`${ids}-hint`} className="text-muted-foreground">
          {t("colourKey.nameHint")}
        </p>
      </div>
      <ul className="flex flex-col gap-1 px-1">
        {HIGHLIGHT_COLORS.map((c, i) => {
          const own = upFirst(t(`menu.colors.${c}`));
          return (
            <li key={c} className="flex items-center gap-2">
              <span
                aria-hidden
                className="size-3.5 shrink-0 rounded-full ring-1 ring-foreground/15"
                style={{ background: HIGHLIGHT_SWATCH[c] }}
              />
              <Input
                // Asked for to type in: the first field takes focus
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus={i === 0}
                aria-label={t("colourKey.nameFor", { color: own })}
                aria-describedby={`${ids}-hint`}
                value={draft[c] ?? ""}
                placeholder={own}
                maxLength={HIGHLIGHT_LABEL_MAX}
                autoComplete="off"
                onChange={(e) => setDraft((d) => ({ ...d, [c]: e.target.value }))}
                className="h-8 rounded-control px-2 md:text-control"
              />
            </li>
          );
        })}
      </ul>
      <div className="flex justify-end gap-1">
        <Button type="button" variant="ghost" size="compact" onClick={() => onDone(false)}>
          {t("colorNames.cancel")}
        </Button>
        <Button type="submit" variant="paper" size="compact">
          {t("colorNames.save")}
        </Button>
      </div>
    </form>
  );
}
