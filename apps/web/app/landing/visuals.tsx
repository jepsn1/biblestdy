import { HIGHLIGHT_COLORS, type HighlightColor } from "@biblestdy/shared";
import { Check, ChevronLeft, ChevronRight, ChevronDown, Ellipsis, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { HIGHLIGHT_BG, HIGHLIGHT_SWATCH, NOTE_INK, NOTE_INK_TEXT } from "~/reader/highlight-colors";
import { bracketPath, scribblePath } from "~/reader/scribble";
import { cn, focusRing } from "~/lib/utils";

/** Landing-page illustrations: small, real-looking pieces of the reader
 * (same tokens, inks and scribble geometry as the app), no data. Scripture
 * is the World English Bible (public domain), English in every UI language;
 * only the reader's own notes are localized. Decorative pieces are
 * aria-hidden — the section copy says the same in words. */

const wash = (c: HighlightColor) => ({
  backgroundImage: `linear-gradient(${HIGHLIGHT_BG[c]}, ${HIGHLIGHT_BG[c]})`,
});

/** Paper's reading face, pinned — the visitor's stored style must not leak in. */
const PAPER_FONT = "[--font-reading:'Literata_Variable',ui-serif,Georgia,serif]";

/** A hand-drawn pen underline beneath its children, one stroke under each line
 * they take; inks itself on load. */
export function InkUnderline({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const [lines, setLines] = useState<{ x: number; y: number; width: number }[]>([]);
  useEffect(() => {
    // Also runs when the font lands, the language or the text size changes:
    // each gives the box another size
    const observer = new ResizeObserver(() => {
      // Can still fire once after the page is left
      if (!box.current || !words.current) return;
      const at = box.current.getBoundingClientRect();
      const rects = [...words.current.getClientRects()];
      setLines(rects.map((r, i) => ({ x: r.left - at.left, y: (at.height / rects.length) * (i + 1), width: r.width })));
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <span ref={box} className="relative inline-block">
      <span ref={words}>{children}</span>
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
        {lines.map(({ x, y, width }, i) => (
          <path
            key={i}
            d={penLine(x + width * 0.04, y, width * 0.92)}
            pathLength={1}
            className="landing-ink"
            fill="none"
            stroke="var(--primary)"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
        ))}
      </svg>
    </span>
  );
}

/** One stroke of the pen, a little uneven and rising at its end. */
function penLine(x: number, y: number, width: number): string {
  const at = (part: number, dy: number) => `${(x + width * part).toFixed(1)} ${(y + dy).toFixed(1)}`;
  return `M ${at(0, 4)} Q ${at(0.2, -0.5)} ${at(0.41, 2.5)} T ${at(0.8, 1.5)} Q ${at(0.91, 1)} ${at(1, -1)}`;
}

/** Card art: a verse with a wash you can recolour (the one interactive toy). */
export function HighlightDemo() {
  const { t } = useTranslation();
  const [color, setColor] = useState<HighlightColor>("gold");
  return (
    <div className="flex flex-1 flex-col justify-between gap-3">
      <p aria-hidden className="font-serif text-reading leading-relaxed">
        <span
          className="rounded-[3px] px-0.5 box-decoration-clone transition-[background-image]"
          style={wash(color)}
        >
          Yahweh is my shepherd;
        </span>{" "}
        I shall lack nothing.
        <span className="mt-1 block font-sans text-control text-muted-foreground">Psalm 23:1</span>
      </p>
      <div role="group" aria-label={t("landing.vis.tryColours")} className="flex flex-wrap items-center">
        <span className="w-full text-control text-muted-foreground">{t("landing.vis.tryColours")}</span>
        {HIGHLIGHT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={t(`menu.colors.${c}`)}
            aria-pressed={color === c}
            onClick={() => setColor(c)}
            className={cn(
              // 44 under a finger, its row as wide as the text above it
              "-ml-[8px] flex size-[44px] items-center justify-center rounded-full not-first-of-type:-ml-[6px]",
              focusRing,
            )}
          >
            <span
              className="flex size-[28px] items-center justify-center rounded-full shadow-[inset_0_0_0_1px_var(--hair)]"
              style={{ background: HIGHLIGHT_SWATCH[c] }}
            >
              {color === c && <Check aria-hidden className="size-4 text-[oklch(0.25_0.02_80)]" strokeWidth={2.5} />}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

const BE_STILL = scribblePath(0, 0, 100, 20, "landing-be-still");
const BRACKET = bracketPath(6, 2, 58, "landing-ps46", 1);

/** Card art: a pen circle + bracket and a scribbled thought in the margin. */
export function MarginDemo() {
  const { t } = useTranslation();
  return (
    <div aria-hidden className="grid grid-cols-[1rem_1fr] gap-x-2">
      <svg viewBox="0 0 16 60" preserveAspectRatio="none" className="h-full w-4 overflow-visible">
        <path
          d={BRACKET}
          fill="none"
          stroke={NOTE_INK}
          strokeWidth={1.5}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div>
        <p className="font-serif text-reading leading-relaxed">
          “
          <span className="relative inline-block">
            Be still,
            <svg
              viewBox="0 0 100 20"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 size-full overflow-visible"
            >
              <path
                d={BE_STILL}
                fill="none"
                stroke={NOTE_INK}
                strokeWidth={1.5}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </span>{" "}
          and know that I am God.”
        </p>
        <p className="mt-1 text-control text-muted-foreground">Psalm 46:10</p>
        <p
          className="mt-3 -rotate-2 font-serif text-list leading-snug italic"
          style={{ color: NOTE_INK_TEXT }}
        >
          {t("landing.vis.marginNote")}
        </p>
      </div>
    </div>
  );
}

/** A verse as it stands in a list of notes. Drawn, not to be pressed. */
export function VerseMark({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex min-h-6 items-center rounded-chip bg-wash-fill px-[8px] text-control font-medium text-foreground">{children}</span>;
}
/** A topic, as under a note. */
export function TopicMark({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex min-h-8 items-center rounded-full bg-wash-fill px-[14px] text-control font-medium text-foreground">{children}</span>;
}

/** Card art: a note as it lies in the list. */
export function NoteDemo() {
  const { t } = useTranslation();
  return (
    <div aria-hidden className="surface-card rounded-field p-[16px]">
      <p className="font-serif text-reading font-semibold">{t("landing.vis.noteTitle")}</p>
      <p className="mt-1 font-serif text-control text-muted-foreground">{t("landing.vis.noteBody")}</p>
      <div className="mt-3 flex flex-wrap gap-[8px]">
        <VerseMark>Ps 46:10</VerseMark>
        <VerseMark>1 Kgs 19:12</VerseMark>
      </div>
    </div>
  );
}

export const PASSAGES = [
  {
    ref: "John 3:16",
    text: "For God so loved the world, that he gave his only born Son…",
    hl: "gold" as HighlightColor,
  },
  {
    ref: "Romans 5:8",
    text: "But God commends his own love toward us, in that while we were yet sinners, Christ died for us.",
    hl: "rose" as HighlightColor,
  },
  {
    ref: "1 John 4:9",
    text: "By this God’s love was revealed in us, that God has sent his only born Son into the world…",
    hl: "green" as HighlightColor,
  },
];

/** One note, three passages: hand-drawn threads from each passage to the note. */
export function ConnectionsDiagram() {
  const { t } = useTranslation();
  return (
    <figure>
      <div aria-hidden>
        <div className="grid grid-cols-1 gap-4 @min-[40rem]:grid-cols-3">
          {PASSAGES.map((p) => (
            <div key={p.ref} className="surface-card p-[20px]">
              <p className="text-control text-muted-foreground">{p.ref}</p>
              <p className="mt-1 font-serif text-phone">
                <span className="rounded-[3px] px-0.5 box-decoration-clone" style={wash(p.hl)}>
                  {p.text}
                </span>
              </p>
            </div>
          ))}
        </div>
        {/* Threads (desktop): from each card's foot to the note's head */}
        <svg
          viewBox="0 0 300 60"
          preserveAspectRatio="none"
          className="hidden h-16 w-full overflow-visible @min-[40rem]:block"
        >
          {[
            "M 50 2 C 52 30, 120 28, 146 58",
            "M 150 2 C 148 22, 152 38, 150 58",
            "M 250 2 C 247 30, 180 30, 154 58",
          ].map((d) => (
            <path
              key={d}
              d={d}
              fill="none"
              stroke={NOTE_INK}
              strokeWidth={1.5}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        <div className="mx-auto mt-4 max-w-[26rem] surface-card bg-door p-[20px] @min-[40rem]:mt-0">
          <p className="label">{t("landing.mock.noteLabel")}</p>
          <p className="mt-1 font-serif text-lead font-medium">{t("landing.mock.noteTitle")}</p>
          <p className="mt-1 font-serif text-phone text-muted-foreground">{t("landing.mock.noteBody")}</p>
          <div className="mt-4 flex flex-wrap gap-[8px]">
            <TopicMark>{t("landing.mock.topic1")}</TopicMark>
            <TopicMark>{t("landing.mock.topic2")}</TopicMark>
          </div>
        </div>
      </div>
      <figcaption className="mt-5 text-center text-control text-muted-foreground">
        {t("landing.vis.diagramCaption")}
      </figcaption>
    </figure>
  );
}

/** The four looks, each a real token subtree (force-light / dark / clean). */
export function LooksRow() {
  const { t } = useTranslation();
  const looks = [
    { cls: cn("force-light", PAPER_FONT), style: t("readerStyle.paper"), theme: t("theme.light") },
    { cls: cn("dark", PAPER_FONT), style: t("readerStyle.paper"), theme: t("theme.dark") },
    { cls: "force-light style-clean", style: t("readerStyle.clean"), theme: t("theme.light") },
    { cls: "dark style-clean", style: t("readerStyle.clean"), theme: t("theme.dark") },
  ];
  return (
    <figure>
    <div className="grid grid-cols-1 gap-4 @min-[20rem]:grid-cols-2">
      {looks.map((l) => (
        <figure key={l.cls} className="m-0">
          <div
            aria-hidden
            className={cn(
              l.cls,
              "rounded-card bg-background p-[20px] text-foreground shadow-rest forced-colors:border",
            )}
          >
            <p className="font-serif text-lead font-medium">John 1</p>
            <p className="mt-1 font-serif text-phone">
              <sup className="mr-0.5 font-sans text-[0.65em] text-muted-foreground">1</sup>
              <span className="rounded-[2px] box-decoration-clone" style={wash("gold")}>
                In the beginning was the Word,
              </span>{" "}
              and the Word was with God, and the Word was God.
            </p>
          </div>
          <figcaption className="mt-1.5 text-center text-control text-muted-foreground">
            {l.style} · {l.theme}
          </figcaption>
        </figure>
      ))}
    </div>
      <figcaption className="mt-4 text-center text-control text-muted-foreground">{t("landing.vis.looksCaption")}</figcaption>
    </figure>
  );
}

/** A phone showing one column of the page, as the reader does on phones. */
export function PhoneMock() {
  const { t } = useTranslation();
  return (
    <figure className="m-0 flex flex-col items-center">
      <div aria-hidden className="w-64 max-w-full rounded-[2.5rem] bg-foreground/85 p-[7px] shadow-float dark:bg-(--hair)">
        <div className="overflow-hidden rounded-[calc(2.5rem-7px)] bg-background">
          <div className="flex items-center gap-[8px] border-b border-hair bg-page px-[18px] pt-[14px] pb-[8px] text-control">
            <span className="font-serif font-semibold">John 1</span>
            <ChevronDown className="-ml-1 size-4 text-muted-foreground" />
            <span className="text-muted-foreground">WEB</span>
            <Ellipsis className="ml-auto size-4" />
          </div>
          <p className="px-[18px] pt-4 pb-5 font-serif text-phone leading-[1.75]">
            <sup className="mr-0.5 font-sans text-[0.65em] text-muted-foreground">4</sup>
            In him was life, and{" "}
            <span className="rounded-[2px] box-decoration-clone" style={wash("amber")}>
              the life was the light of men.
            </span>{" "}
            <sup className="mr-0.5 font-sans text-[0.65em] text-muted-foreground">5</sup>
            The light shines in the darkness, and the darkness hasn’t overcome it.
          </p>
          <div className="flex items-center justify-between bg-page px-[14px] pt-[12px] pb-[22px] text-list font-medium shadow-dock">
            <ChevronLeft className="size-4" />
            <span className="flex items-center gap-[6px]">
              <Search className="size-4" />
              {t("nav.search")}
            </span>
            <ChevronRight className="size-4" />
          </div>
        </div>
      </div>
      <figcaption className="mt-4 max-w-64 text-center text-control text-pretty text-muted-foreground">{t("landing.vis.phoneCaption")}</figcaption>
    </figure>
  );
}
