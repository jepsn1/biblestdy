import { anchorReference, parseScriptureHref, type Translation } from "@biblestdy/shared";
import { localRef } from "@biblestdy/shared/versification";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { $getSelection, $isNodeSelection, type LexicalEditor, type NodeKey } from "lexical";
import { Fragment, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { bookLocale, useBookName } from "~/lib/book-name";
import { useFumsView } from "~/lib/fums";
import { hideKeyboard } from "~/lib/native-touch";
import { api } from "~/lib/query";
import { referenceLabel } from "~/lib/reference-label";
import "../locales/clipping";
import { useReadingTranslationId } from "../notes/add-reference";
import { chipOpensOnClick, touchStayed, touchTapOpens } from "./chip-click";
import { clipAddress, cutFrom, lettersOf, penOf, type Clipping } from "./clipping";
import { penMark, tornPaper, washOf } from "./clipping-shape";
import type { Rect } from "./ink-geometry";
import { ScriptureRefContext } from "./ref-context";
import { hoverRef, useRefHover } from "./spotlight";

/** Enter on a selected one: the verse in the Bible. */
const opens = new EventTarget();
export const requestOpenClipping = (key: NodeKey) => void opens.dispatchEvent(new CustomEvent("open", { detail: key }));

let lastScrollAt = -Infinity;
if (typeof document !== "undefined") document.addEventListener("scroll", (e) => void (lastScrollAt = e.timeStamp), { capture: true, passive: true });

const translationsQuery = { queryKey: ["translations"], queryFn: () => api<Translation[]>("/api/translations"), staleTime: Infinity };

/** Whether it is on screen, or within `margin` of it. Once true it stays so. */
export function useSeen(ref: React.RefObject<HTMLElement | null>, margin: string): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver((all) => all.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: margin });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, margin, seen]);
  return seen;
}

/**
 * An annotation or a highlight in a note, as a strip torn out of the Bible page:
 * the verses in full strength with the pen's mark and the highlighter's colour on
 * the words, a line of what stands around them faded, the annotation in the
 * note's ink, and where it is from. A press
 * shows the verse in the Bible.
 *
 * The verse comes from the reader's own chapter query, in the translation it was
 * written in, when the strip nears the screen (a chapter costs reading quota).
 * Until then, and without a network, its room is kept.
 */
export function ClippingView({ editor, nodeKey, clipping }: { editor: LexicalEditor; nodeKey: NodeKey; clipping: Clipping }) {
  const { t, i18n } = useTranslation();
  const { onRead, mobile, kit } = useContext(ScriptureRefContext);
  const { chapterQuery, retryWhenLimited, showVerses, wordRects, lineRuns } = kit.bible;
  const queryClient = useQueryClient();
  const readingId = useReadingTranslationId();
  const box = useRef<HTMLDivElement>(null);
  const verse = useRef<HTMLDivElement>(null);
  const near = useSeen(box, "600px");
  const onScreen = useSeen(box, "0px");
  const { data: translations } = useQuery(translationsQuery);
  const translation = translations?.find((x) => x.id === clipping.translationId);
  const withdrawn = !!translations && !translation;
  const { data: chapter, error, fetchStatus } = useQuery({
    ...chapterQuery(clipping.translationId, clipping),
    ...retryWhenLimited,
    enabled: near && !withdrawn,
  });
  const cut = useMemo(() => (chapter ? cutFrom(chapter, clipping) : null), [chapter, clipping]);
  useFumsView(onScreen && cut ? chapter : null);
  const count = cut?.count ?? 0;
  useEffect(() => (count ? showVerses(count) : undefined), [count, showVerses]);

  const locale = bookLocale(i18n.language);
  const label = referenceLabel(anchorReference(clipping), useBookName(), locale);
  const abbr = translation?.abbreviation ?? clipping.abbr;

  // The paper, the pen and the room kept follow the strip's own size
  const [drawn, setDrawn] = useState({ w: 0, h: 0, mark: "", wash: [] as Rect[], lines: 0 });
  const seed = clipAddress(clipping);
  useLayoutEffect(() => {
    const el = box.current;
    const text = verse.current;
    if (!el || !text) return;
    const measure = () => {
      const at = text.getBoundingClientRect();
      const runsOf = (words: string) =>
        lineRuns(
          [...text.querySelectorAll(words)].flatMap(wordRects).map((r): Rect => ({
            left: r.left - at.left,
            right: r.right - at.left,
            top: r.top - at.top,
            bottom: r.bottom - at.top,
          })),
        );
      const kind = penOf(clipping);
      const { fontSize, lineHeight } = getComputedStyle(text);
      const next = {
        w: el.offsetWidth,
        h: el.offsetHeight,
        mark: kind ? penMark(kind, runsOf("[data-marked] > span"), { left: 0, right: at.width }, seed) : "",
        wash: washOf(runsOf("[data-lit] > span"), parseFloat(lineHeight)),
        lines: Math.ceil(lettersOf(clipping) / Math.max(12, at.width / (parseFloat(fontSize) * 0.47))),
      };
      setDrawn((d) => (JSON.stringify(d) === JSON.stringify(next) ? d : next));
    };
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    // The same size, other letters: a font that came late, the other reader style
    const looks = new MutationObserver(() => requestAnimationFrame(measure));
    looks.observe(document.documentElement, { attributeFilter: ["class"] });
    void document.fonts?.ready.then(measure);
    document.fonts?.addEventListener("loadingdone", measure);
    return () => {
      sizes.disconnect();
      looks.disconnect();
      document.fonts?.removeEventListener("loadingdone", measure);
    };
  }, [cut, clipping, seed, wordRects, lineRuns]);
  const { paper, tears } = useMemo(() => tornPaper(drawn.w, drawn.h, seed), [drawn.w, drawn.h, seed]);

  const [selected, setSelected] = useState(false);
  useEffect(() => {
    const read = () =>
      editor.getEditorState().read(() => {
        const sel = $getSelection();
        setSelected($isNodeSelection(sel) && sel.has(nodeKey));
      });
    read();
    return editor.registerUpdateListener(read);
  }, [editor, nodeKey]);

  // One relation with the page, as a chip has: hovered here, lit there, and back
  const { href } = clipping;
  const hovered = useRefHover();
  const outlined = !!href && hovered?.from === "page" && hovered.keys.includes(href);
  const lights = (on: boolean) => hoverRef(on && href ? { from: "note", keys: [href] } : null);
  useEffect(() => () => hoverRef(null), []);

  const open = async () => {
    if (!onRead) return;
    if (mobile) hideKeyboard();
    const { book, chapter, startVerse: verse, endVerse, translationId } = clipping;
    const here = { book, chapter, verse, ...(endVerse > verse && { endVerse }) };
    const ref = parseScriptureHref(href) ?? here;
    if (readingId === translationId) return onRead(ref, here);
    const list = await queryClient.fetchQuery(translationsQuery).catch(() => undefined);
    const reading = list?.find((x) => x.id === readingId);
    const there = href && reading ? localRef(ref, reading.abbreviation) : null;
    // Where the translation being read has it, else in the one it was cut from
    if (there) onRead(ref, there.ref);
    else onRead(ref, here, translationId);
  };
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    const on = (e: Event) => (e as CustomEvent<NodeKey>).detail === nodeKey && void latest.current();
    opens.addEventListener("open", on);
    return () => opens.removeEventListener("open", on);
  }, [nodeKey]);

  // A press, as on a chip (chip-click.ts): a finger opens at the lift, so the
  // note is never focused and no keyboard comes
  const pressed = useRef<{ x: number; y: number } | null>(null);
  const touched = useRef<{ x: number; y: number; t: number; sinceScroll: number } | null>(null);
  const lifted = useRef(-Infinity);
  const mouse = useRef(true);

  const status = (error as { init?: ResponseInit } | null)?.init?.status;
  const missing = chapter ? !cut : status === 404 || withdrawn;
  const why = missing ? "gone" : fetchStatus === "paused" || (error && !navigator.onLine) ? "offline" : error ? "failed" : null;
  const say = { ref: label, abbr, words: clipping.words.replace(/\s+/g, " ") };

  return (
    // The keys reach it through the editor (ref-keys: the arrows and Backspace
    // select it, Enter opens it); a screen reader's press is a bare click
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events
    <div
      ref={box}
      role="link"
      tabIndex={-1}
      aria-label={t(`clipping.${clipping.color ? (clipping.words ? "litName" : "lit") : clipping.words ? "name" : "nameOnly"}`, say)}
      data-clipping=""
      data-selected={selected || undefined}
      data-hover={outlined || undefined}
      className="clipping"
      onPointerDown={(e) => void (mouse.current = e.pointerType === "mouse")}
      onPointerEnter={() => lights(true)}
      onPointerLeave={() => lights(false)}
      onTouchStart={(e) => {
        const at = e.touches[0];
        touched.current = e.touches.length === 1 ? { x: at.clientX, y: at.clientY, t: e.timeStamp, sinceScroll: e.timeStamp - lastScrollAt } : null;
      }}
      onTouchCancel={() => void (touched.current = null)}
      onTouchEnd={(e) => {
        const from = touched.current;
        const at = e.changedTouches[0];
        touched.current = null;
        lifted.current = e.timeStamp;
        if (!from || !at) return;
        const to = { x: at.clientX, y: at.clientY };
        if (touchStayed(from, to)) e.preventDefault();
        if (touchTapOpens({ from, to, ms: e.timeStamp - from.t, sinceScroll: from.sinceScroll })) void open();
      }}
      onMouseDown={(e) => {
        if (!mouse.current || e.button !== 0) return;
        e.preventDefault(); // no caret in it
        pressed.current = { x: e.clientX, y: e.clientY };
      }}
      onClick={(e) => {
        if (e.timeStamp - lifted.current < 800) return;
        const from = pressed.current;
        pressed.current = null;
        if (e.detail === 0 || chipOpensOnClick({ mouse: mouse.current, button: e.button, from, to: { x: e.clientX, y: e.clientY } })) void open();
      }}
    >
      <svg aria-hidden className="clipping-paper">
        <path d={paper} />
        <path d={tears} />
      </svg>
      <div aria-hidden>
        <div ref={verse} data-scripture="" lang={translation?.language} className="clipping-verse" style={cut || why === "gone" ? undefined : { minHeight: `${drawn.lines * 1.7}em` }}>
          {cut ? (
            <>
              {clipping.color && (
                <svg className="clipping-wash" style={{ fill: `var(--hl-${clipping.color}, var(--hl-gold))` }}>
                  {drawn.wash.map((r, i) => (
                    <rect key={i} x={r.left} y={r.top} width={r.right - r.left} height={r.bottom - r.top} rx="3" />
                  ))}
                </svg>
              )}
              {cut.before && <span className="clipping-around">{cut.before} </span>}
              {cut.verses.map((v, i) => (
                <span key={v.verse} data-verse={v.verse}>
                  <sup>{v.label}</sup>
                  {v.runs.map((r, j) => (
                    <span key={j}>
                      {j > 0 && " "}
                      {r.marked || r.lit ? (
                        <span data-marked={r.marked ? "" : undefined} data-lit={r.lit ? "" : undefined}>
                          {/* Each its own box: a line's last space is no part of the mark */}
                          {r.text.split(" ").map((w, n) => (
                            <Fragment key={n}>
                              {n > 0 && " "}
                              <span>{w}</span>
                            </Fragment>
                          ))}
                        </span>
                      ) : (
                        r.text
                      )}
                    </span>
                  ))}
                  {i === 0 && cut.gap ? " … " : " "}
                </span>
              ))}
              {cut.after && (
                <span className="clipping-around">
                  <sup>{cut.after.label}</sup>
                  {cut.after.text}
                </span>
              )}
              <svg className="clipping-ink">
                <path d={drawn.mark} />
              </svg>
            </>
          ) : (
            why && <p className="font-sans text-control text-muted-foreground">{t(`clipping.${why}`, say)}</p>
          )}
        </div>
        {clipping.words && <p className="clipping-words">{clipping.words}</p>}
        <p className="font-sans text-meta font-medium text-muted-foreground">
          {label} · {abbr}
        </p>
      </div>
    </div>
  );
}
