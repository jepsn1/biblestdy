import { useTranslation } from "react-i18next";
import type { Annotation, AnnotationMark } from "@biblestdy/shared";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { cn, focusRing } from "~/lib/utils";
import { marginSheet } from "./margin-sheet-loader";
import { useLazyModule } from "~/lib/lazy-module";
import { NOTE_INK, NOTE_INK_TEXT, NOTE_INK_TEXT_ACTIVE } from "./highlight-colors";
import {
  columnOf,
  lineRuns,
  pageOfColumn,
  sideOfSpan,
  type PagedFlow,
  type Rect,
} from "./ink-geometry";
import type { Arrow, FreeBox, Range } from "./margin-layout";
import { marginLayout } from "./margin-layout-loader";
import { useMarginShare } from "./margin-share";
import { wordRects } from "./word-rects";
import { SPOT_FADE, touchesSpot, type SpotRange } from "./spotlight";
import { sameData, useMeasure, useSameData } from "./use-measure";
import {
  bracketPath,
  leaderPath,
  SCRIBBLE_PAD_X,
  SCRIBBLE_PAD_Y,
  contourPath,
  roundedScribblePath,
  scribblePath,
  underlinePath,
} from "./scribble";

/**
 * Pen annotations: every annotation is a circled span plus a draggable, resizable
 * handwriting box (Excalidraw-style) connected by a hand-drawn arrow that
 * re-binds live. Never-dragged annotations start in the outer margin lane.
 * Placement/width persist as an offset from the anchored words' center, so a
 * annotation travels with its verse across reflow/pagination. The others are
 * placed afresh on every page (margin-layout.ts): near their words, never on
 * each other. Park the box right
 * next to its circle and the arrow disappears — the interlinear-gloss look,
 * placed by hand.
 */

const LANE = 190; // default box width, and the margin lane it starts in
const GAP = 20; // px between content box and the default lane
const MIN_W = 90;
const MAX_W = 600;
const EDGE = 64; // px kept clear at the pane edges (sheet-layout GUTTER, 60px: the tool palette, left)
const PAGE_AIR = 8; // px a box keeps from the pane's top and bottom
const LEAVE = 3; // px between a box's words and its arrow
const GUTTER_MIN = 20; // px between a box and the text for an arrow to turn in
const ARROW_MIN_DIST = 40; // box closer than this to the circle: no arrow

const BRACKET_GAP = 10; // bracket spine sits this far left of the span's lines
type Box = { x: number; y: number; w: number; h: number };
/** lines: distinct text lines the span covers — 1 = circle it, 2+ = bracket */
type Placement = {
  annotation: Annotation;
  box: Box;
  /** The marked words' line runs (pane space). */
  runs: Rect[];
  /** The text column's own edges (pane space). */
  column: { left: number; right: number };
  /** Column edge on the bracket side (pane space), see Pen.edge. */
  edge: number;
  lines: number;
  colSide: "left" | "right"; // which column of the spread the span sits in
  laneCenter: { x: number; y: number };
  /** Default box width: LANE, narrower when the pane's lanes shrink (#51). */
  laneWidth: number;
  /** How these words are marked (stored choice, else by line count). */
  shape: AnnotationMark;
  /** One placement per text column the span falls in: `annotation id:column`. */
  key: string;
  /** A span split across columns shows its box again beside the rest of
   * its words — layout only, never stored. A copy sits at its lane spot
   * (no drag/resize); the original (first column) keeps the stored place. */
  copy: boolean;
};
/** What the placing rule knows of one box: plain data, shared between the
 * page's chapters (margin-share.ts). */
type MarginItem = {
  p: Placement;
  /** Placed by the reader: never moved. */
  own: boolean;
  /** Being dragged or resized right now: where its arrow starts. */
  drag: { id: string; x: number; y: number } | null;
  resize: { id: string; cx: number; w: number } | null;
  size: { h: number; line: number };
  whole: boolean;
};
type Size = MarginItem["size"];
const NO_SIZE: Size = { h: 22, line: 22 }; // before it is measured: one line

const isOwn = (p: Placement) => !p.copy && (p.annotation.width != null || (p.annotation.offsetX != null && p.annotation.offsetY != null));

/** Shown places of every box nobody placed, and every arrow's way. */
function layOut(rule: typeof import("./margin-layout"), items: MarginItem[], geo: InkGeometry) {
  const shown = new Map<string, { y: number; lines: number | null }>();
  const room = { top: PAGE_AIR, bottom: geo.region.h - PAGE_AIR };
  for (const side of ["left", "right"] as const) {
    const free = items.filter((i) => !i.own && i.p.colSide === side);
    if (free.length === 0) continue;
    // Text order: by the first marked words
    free.sort((a, b) => a.p.box.y - b.p.box.y || (a.p.runs[0]?.left ?? 0) - (b.p.runs[0]?.left ?? 0));
    const { x, laneWidth } = { x: free[0].p.laneCenter.x, laneWidth: free[0].p.laneWidth };
    // In the lane or further out (its arrow passes the lane)
    const fixed: Range[] = items.flatMap((i) => {
      if (!i.own) return [];
      const g = geom(i.p, null, null, i.size.h, i.p.laneCenter.y);
      const beside = side === "left" ? g.boxLeft < x + laneWidth / 2 : g.boxLeft + g.w > x - laneWidth / 2;
      return beside ? [{ top: g.cy - i.size.h / 2, bottom: g.cy + i.size.h / 2 }] : [];
    });
    const boxes: FreeBox[] = free.map((i) => ({ key: i.p.key, want: i.p.laneCenter.y, height: i.size.h, line: i.size.line, whole: i.whole }));
    for (const [key, at] of rule.stackBoxes(boxes, fixed, room)) shown.set(key, at);
  }

  const arrows: Arrow[] = [];
  for (const i of items) {
    const y = shown.get(i.p.key)?.y ?? i.p.laneCenter.y;
    const g = geom(i.p, i.drag, i.resize, i.size.h, y);
    const side = g.boxLeft + g.w <= geo.textLeft - GUTTER_MIN ? "left" : g.boxLeft >= geo.textRight + GUTTER_MIN ? "right" : null;
    if (!side || !g.showArrow) continue;
    arrows.push({ key: i.p.key, side, x: g.departX, y: g.cy, ...landing(i.p, side, g.cy) });
  }
  const wall = BRACKET_GAP + 6;
  return { shown, routes: rule.routeArrows(arrows, { left: geo.textLeft - wall, right: geo.textRight + wall }, geo.lineHeight) };
}

/** The marked line an arrow from this side goes to, and how it gets in. */
function landing(p: Placement, side: "left" | "right", y: number): Pick<Arrow, "land" | "line" | "reach"> & { run: Rect | null } {
  const reach = (r: Range) => ({ top: Math.min(r.top + 8, (r.top + r.bottom) / 2), bottom: Math.max(r.bottom - 8, (r.top + r.bottom) / 2) });
  const middle = (r: Range) => (r.top + r.bottom) / 2;
  if (p.shape === "bracket") {
    const block = { top: p.box.y, bottom: p.box.y + p.box.h };
    // A bracket stands on its own column's outer side only
    if (side === p.colSide) return { land: "edge", line: middle(block), reach: reach(block), run: null };
  }
  const gapTo = (r: Rect) => (side === "left" ? r.left - p.column.left : p.column.right - r.right);
  const near = [...p.runs].sort((a, b) => Math.abs(middle(a) - y) - Math.abs(middle(b) - y));
  const atEdge = p.shape === "circle" && p.lines === 1 ? undefined : near.find((r) => gapTo(r) < 12);
  if (atEdge) return { land: "edge", line: middle(atEdge), reach: reach(atEdge), run: atEdge };
  const run = near.sort((a, b) => gapTo(a) - gapTo(b))[0] ?? null;
  return { land: "gap", line: run ? middle(run) : p.box.y + p.box.h / 2, reach: { top: p.box.y, bottom: p.box.y + p.box.h }, run };
}
/** A circle/bracket on the words, in the content box's page-independent
 * space (drawn in the layer that slides with the text). One per page an
 * anchor's words fall on. */
type Pen = {
  key: string;
  /** Its annotation. */
  markId: string;
  box: Box;
  lines: number;
  /** The marked words' line runs (content-box space): contour + underline. */
  runs: Rect[];
  /** The text column's edge on the bracket side (clear of indents and verse numbers). */
  edge: number;
  colSide: "left" | "right";
  shape: AnnotationMark;
};

/** Stored choice, else auto: one line circled, several bracketed. */
const shapeOf = (mark: AnnotationMark | null | undefined, lines: number): AnnotationMark =>
  mark ?? (lines > 1 ? "bracket" : "circle");

/** One mark's ink: bracket beside the lines, a loop round one line (a
 * rounded loop round several), a box that follows the words, or an underline. */
function penPath(
  shape: AnnotationMark,
  box: Box,
  lines: number,
  runs: Rect[],
  side: "left" | "right",
  edge: number,
  seed: string,
) {
  if (shape === "contour") return contourPath(runs, seed);
  if (shape === "underline") return underlinePath(runs, seed);
  if (shape === "bracket")
    return bracketPath(
      spineX(box, side, edge),
      box.y + 2,
      box.y + box.h - 2,
      seed,
      side === "left" ? 1 : -1,
    );
  return lines > 1 ? roundedScribblePath(box.x, box.y, box.w, box.h, seed) : scribblePath(box.x, box.y, box.w, box.h, seed);
}

/** A bracket's spine: BRACKET_GAP off the text column. */
const spineX = (box: Box, side: "left" | "right", edge: number) =>
  side === "left" ? Math.min(box.x, edge) - BRACKET_GAP : Math.max(box.x + box.w, edge) + BRACKET_GAP;

/** An anchor's words in one text column (content-box space, every page). */
type Seg = {
  col: number;
  page: number;
  box: Box;
  lines: number;
  runs: Rect[];
  /** The column's edges; `side` picks the bracket's. */
  edgeL: number;
  edgeR: number;
  side: "left" | "right";
};

/** Everything the ink layer reads from the DOM, page-independent: margin
 * items project it onto the current page without re-measuring. */
type InkGeometry = {
  region: { w: number; h: number };
  leftLaneRight: number;
  /** The page's text, first column's left edge to last column's right. */
  textLeft: number;
  textRight: number;
  /** From one line of text to the next. */
  lineHeight: number;
  rightLaneLeft: number;
  /** Content box left / top in the region (page 0's position). */
  contentLeft: number;
  boxTop: number;
  stride: number;
  /** Segments per annotation id. */
  anchors: Record<string, Seg[]>;
};
const NO_REGION = { w: 0, h: 0 };

/** Box center, width and arrow endpoints, honoring an active drag/resize,
 * then stored placement, then the default lane. */
function geom(
  p: Placement,
  drag: { id: string; x: number; y: number } | null,
  resize: { id: string; cx: number; w: number } | null,
  boxH: number, // measured handwriting-box height
  laneY: number, // shown height of a box nobody placed (margin-layout.ts)
  forced?: "up" | "down", // the way its arrow comes in, when routed
) {
  const aCX = p.box.x + p.box.w / 2;
  const aCY = p.box.y + p.box.h / 2;
  let cx: number;
  let cy: number;
  if (!p.copy && drag && drag.id === p.annotation.id) {
    ({ x: cx, y: cy } = drag);
  } else if (!p.copy && p.annotation.offsetX != null && p.annotation.offsetY != null) {
    cx = aCX + p.annotation.offsetX;
    cy = aCY + p.annotation.offsetY;
  } else {
    cx = p.laneCenter.x;
    cy = laneY;
  }
  // A copy stays inside the lane, however wide the original was made
  let w = p.copy ? Math.min(p.annotation.width ?? p.laneWidth, p.laneWidth) : (p.annotation.width ?? p.laneWidth);
  if (!p.copy && resize && resize.id === p.annotation.id) {
    cx = resize.cx;
    w = resize.w;
  }
  const side: "left" | "right" = cx < aCX ? "left" : "right";
  // Flip to the top approach as soon as the annotation rises past the circle's
  // centerline (small bias keeps untouched lane annotations on the classic
  // under-run) — flipping later forces a hard bend near the arrowhead.
  const above = forced ? forced === "down" : cy < aCY - 4;
  const noteEdgeX = side === "left" ? cx + w / 2 : cx - w / 2;
  let anchorX: number;
  let anchorY: number;
  if ((p.shape === "circle" && p.lines > 1) || p.shape === "contour" || p.shape === "underline") {
    // Rounded loop round a block: land on the edge facing the annotation
    const l = p.box.x - SCRIBBLE_PAD_X;
    const r = p.box.x + p.box.w + SCRIBBLE_PAD_X;
    if (cx < l || cx > r) {
      anchorX = cx < l ? l - 3 : r + 3;
      anchorY = Math.min(Math.max(cy, p.box.y + 8), p.box.y + p.box.h - 8);
    } else {
      anchorX = cx;
      anchorY = above ? p.box.y - SCRIBBLE_PAD_Y - 5 : p.box.y + p.box.h + SCRIBBLE_PAD_Y + 5;
    }
  } else if (p.shape === "bracket") {
    // Bracketed span: bind to the bracket's spine, at the annotation's height.
    // The bracket lives on the span's outer-margin side (its column side).
    anchorX =
      p.colSide === "left"
        ? Math.min(p.box.x, p.edge) - BRACKET_GAP - 3
        : Math.max(p.box.x + p.box.w, p.edge) + BRACKET_GAP + 3;
    anchorY = Math.min(Math.max(cy, p.box.y + 8), p.box.y + p.box.h - 8);
  } else {
    // Circled span: land anywhere along the loop's arc, at the point facing
    // the annotation, the landing height following the ellipse's curve.
    const rx = p.box.w / 2 + SCRIBBLE_PAD_X;
    const ry = p.box.h / 2 + SCRIBBLE_PAD_Y;
    const t = Math.min(Math.max((cx - p.box.x) / p.box.w, 0.02), 0.98);
    const ex = (t - 0.5) * p.box.w; // x-offset from the loop's center
    const bulge = ry * Math.sqrt(Math.max(0, 1 - (ex / rx) ** 2));
    anchorX = p.box.x + p.box.w * t;
    anchorY = above ? aCY - bulge - 5 : aCY + bulge + 5;
  }
  // Box parked above/below its mark (landing point under the text): the
  // arrow departs bottom/top-CENTER, not the side edge — a side departure at
  // text height strikes through the handwriting.
  const vertical = anchorX > cx - w / 2 && anchorX < cx + w / 2;
  const departX = vertical ? cx : noteEdgeX;
  const departY = vertical ? (above ? cy + boxH / 2 + 3 : cy - boxH / 2 - 3) : cy;
  return {
    cx,
    cy,
    w,
    side,
    boxLeft: cx - w / 2,
    departX,
    departY,
    anchorX,
    anchorY,
    approach: (above ? "down" : "up") as "up" | "down",
    // A box parked beside its circle needs no arrow — that's the gloss look
    showArrow: Math.hypot(departX - anchorX, departY - anchorY) > ARROW_MIN_DIST,
  };
}

/** Where a routed arrow's point stands. */
function arrowTip(p: Placement, approach: "up" | "down", level: number, g: ReturnType<typeof geom>): { x: number; y: number } {
  const side = g.side;
  const { land, run } = landing(p, side, g.cy);
  if (land === "edge" && !run) return { x: g.anchorX, y: level };
  // A loop round words in one line: along the gap to its shoulder, never
  // back over the gap (another arrow may run there)
  if (p.shape === "circle" && p.lines === 1) {
    const middle = p.box.y + p.box.h / 2;
    const [rx, ry] = [p.box.w / 2 + SCRIBBLE_PAD_X, p.box.h / 2 + SCRIBBLE_PAD_Y];
    const off = Math.min(Math.abs(level - middle), ry - 3);
    const reach = rx * Math.sqrt(1 - (off / ry) ** 2) + 4;
    const x = p.box.x + p.box.w / 2 + (side === "left" ? -reach : reach);
    return { x, y: middle + (approach === "up" ? off : -off) };
  }
  if (!run) return { x: g.anchorX, y: g.anchorY };
  // Else beside the line's first (or last) marked word
  const off = p.shape === "circle" ? SCRIBBLE_PAD_X + 3 : 6;
  const x = side === "left" ? run.left - off : run.right + off;
  if (land === "edge") return { x, y: level };
  // Underlined: along the gap to the line itself
  if (p.shape === "underline" && approach === "up") return { x, y: run.bottom + 2 };
  return { x, y: approach === "up" ? run.bottom - 3 : run.top + 3 };
}

export function AnnotationMarks({
  annotations: annotationsProp,
  regionRef,
  contentRef,
  flowRef,
  scopeRef,
  page = 0,
  stride = 0,
  penHost,
  marginHidden = false,
  layoutKey,
  activeAnnotationId,
  spot = null,
  compact = false,
  marginBoxes = true,
  onFocus,
  onEdit,
  onRemove,
  onPlace,
  onContinueAsNote,
}: {
  annotations: Annotation[];
  regionRef: RefObject<HTMLDivElement | null>;
  contentRef: RefObject<HTMLElement | null>;
  /** The text flow (carries the page-turn transform). */
  flowRef: RefObject<HTMLElement | null>;
  /** The chapter's own part of the flow, where its words are looked up — a
   * page can carry two chapters (verse numbers repeat). Default: the flow. */
  scopeRef?: RefObject<HTMLElement | null>;
  /** Desktop paging: current page and its width in px (0 = one scroll column). */
  page?: number;
  stride?: number;
  /** Where circles/brackets render: a layer inside the content box that
   * slides with the text, so they turn with their page (#ink slides). */
  penHost: HTMLElement | null;
  /** Mid page-turn: margin boxes, arrows and chips (fixed to the pane) wait
   * out the slide, then fade in at the new page's spots. */
  marginHidden?: boolean;
  /** Anything that moves the words without resizing the boxes (stride,
   * column count, text size) — re-measure on change. A page turn only
   * re-projects the margin items: the words themselves don't move. */
  layoutKey: string;
  activeAnnotationId: string | null;
  /** The spotlit reference (#210): the reader's own marks outside its verses
   * step back — never hidden. */
  spot?: SpotRange | null;
  /** Phone view (#13, #44): single scroll column — brackets sit on the left. */
  compact?: boolean;
  /** Handwriting boxes + arrows in the margin lanes. False when there are no
   * lanes (phones, narrow panes): ChapterText prints each annotation as a
   * line under its verse instead (#63) — circles/brackets stay here. */
  marginBoxes?: boolean;
  onFocus: (id: string | null) => void;
  onEdit: (id: string, text: string | null) => void;
  onRemove: (id: string) => void;
  onPlace: (
    id: string,
    patch: { offsetX?: number; offsetY?: number; width?: number; mark?: AnnotationMark | null },
  ) => void;
  onContinueAsNote?: (anchor: Annotation, text: string) => Promise<boolean>;
}) {
  // Rebuilt by the caller on every render: only new data re-measures
  const annotations = useSameData(annotationsProp);
  const spotlight = spot != null;
  const { t } = useTranslation();
  // Current sheet scale (mobile, #13) — pointer deltas are visual px, box
  // coordinates local px
  const scaleRef = useRef(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  // The editor, and the phone's bracket strips: with the margin sheet
  const sheet = useLazyModule(marginSheet, annotations.length > 0).value;
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [resize, setResize] = useState<{ id: string; cx: number; w: number } | null>(null);
  const boxSizes = useRef(new Map<string, Size>());
  const [, remeasured] = useState(0);
  const measureBox = (id: string) => (el: HTMLDivElement | null) => {
    if (!el) return;
    // The whole text's height, also while only some of its lines show
    const text = el.querySelector<HTMLElement>("[data-ink-text]");
    const line = text ? parseFloat(getComputedStyle(text).lineHeight) || NO_SIZE.line : NO_SIZE.line;
    const h = text ? text.scrollHeight : el.offsetHeight;
    if (!sameData(boxSizes.current.get(id), { h, line })) {
      boxSizes.current.set(id, { h, line });
      remeasured((n) => n + 1); // places and arrows re-derive from the fresh height
    }
  };
  const dragFrom = useRef<{ cx: number; cy: number; px: number; py: number } | null>(null);
  const resizeFrom = useRef<{
    edge: "left" | "right";
    px: number;
    startW: number;
    fixedX: number;
  } | null>(null);
  const didDrag = useRef(false);

  // Cancel edit when clicking outside the open editor.
  useEffect(() => {
    if (!editingId) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-annotation-editing]")) setEditingId(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [editingId]);

  // Measured: page-independent (every page's words, content-box space) —
  // a page turn only re-projects (below), it never re-reads the layout
  const [geo, setGeo] = useState<InkGeometry | null>(null);
  const [region, setRegion] = useState<HTMLElement | null>(null);
  useMeasure(
    () => [regionRef.current, contentRef.current, flowRef.current],
    () => {
      const region = regionRef.current;
      const content = contentRef.current;
      const flowEl = flowRef.current;
      if (!region || !content || !flowEl) return;
      setRegion(region);
      const regionRect = region.getBoundingClientRect();
      const contentRect = content.getBoundingClientRect();
      // Mobile sheet-scale (#13): rects are visual (scaled) px, overlays paint
      // in the region's local space — divide the scale out everywhere.
      const s = regionRect.width / region.offsetWidth || 1;
      scaleRef.current = s;
      const leftLaneRight = (contentRect.left - regionRect.left) / s - GAP;
      const rightLaneLeft = (contentRect.right - regionRect.left) / s + GAP;
      const contentLeft = (contentRect.left - regionRect.left) / s;

      // Words are measured relative to the flow (its page-turn transform
      // cancels out), in the content box's space: x of page n's words runs
      // from n·stride. Margin items convert to the pane for the current page.
      const flowRect = flowEl.getBoundingClientRect();
      const ox = flowEl.offsetLeft;
      const oy = flowEl.offsetTop;
      /** Content-box center of page n — which column a span sits in. */
      const midOf = (n: number) => n * stride + content.offsetWidth / 2;

      // Text columns repeat every colStride (spread: 2 per page); a span
      // split across columns gets one segment per column
      const flowStyle = getComputedStyle(flowEl);
      const colCount = Number(flowStyle.columnCount) || 1;
      const colGap = parseFloat(flowStyle.columnGap) || 0;
      const colStride = (flowEl.clientWidth - colGap * (colCount - 1)) / colCount + colGap;
      const flow: PagedFlow = { x: ox, colStride, pageStride: stride };
      const colWidth = colStride - colGap;
      /** An anchor's words, one segment per page (box + line count),
       * measured straight from the [data-verse][data-word] spans —
       * independent of any wrapper, so overlapping/nested marks all measure
       * correctly. Content-box space. */
      const measureAnchor = (a: {
        startVerse: number;
        startWord: number;
        endVerse: number;
        endWord: number;
      }): Seg[] => {
        const byPage = new Map<number, Rect[]>();
        for (let v = a.startVerse; v <= a.endVerse; v++) {
          const els = (scopeRef?.current ?? flowEl).querySelectorAll<HTMLElement>(`[data-verse="${v}"][data-word]`);
          for (const el of els) {
            const w = Number(el.dataset.word);
            if (v === a.startVerse && w < a.startWord) continue;
            if (v === a.endVerse && w > a.endWord) continue;
            for (const vr of wordRects(el)) {
              const r = {
                left: (vr.left - flowRect.left) / s + ox,
                top: (vr.top - flowRect.top) / s + oy,
                right: (vr.right - flowRect.left) / s + ox,
                bottom: (vr.bottom - flowRect.top) / s + oy,
              };
              const n = columnOf(r, flow);
              byPage.set(n, [...(byPage.get(n) ?? []), r]);
            }
          }
        }
        return [...byPage].sort((x, y) => x[0] - y[0]).map(([n, rects]) => {
          const left = Math.min(...rects.map((r) => r.left));
          const right = Math.max(...rects.map((r) => r.right));
          const top = Math.min(...rects.map((r) => r.top));
          const bottom = Math.max(...rects.map((r) => r.bottom));
          // Distinct (line, column) clusters — same top in the other column of
          // the spread is a different line
          const runs = lineRuns(rects);
          // By the column, not the words' left edge (#164)
          const page = pageOfColumn(n, flow);
          return {
            col: n,
            page,
            box: { x: left, y: top, w: right - left, h: bottom - top },
            lines: runs.length,
            runs,
            edgeL: ox + n * colStride,
            edgeR: ox + n * colStride + colWidth,
            side: compact ? "left" : sideOfSpan(left, right, midOf(page)),
          };
        });
      };
      const anchors: InkGeometry["anchors"] = {};
      for (const annotation of annotations) anchors[annotation.id] = measureAnchor(annotation);
      const next: InkGeometry = {
        region: { w: region.offsetWidth, h: region.offsetHeight },
        leftLaneRight,
        rightLaneLeft,
        textLeft: contentLeft + ox,
        textRight: contentLeft + ox + colCount * colStride - colGap,
        lineHeight: parseFloat(flowStyle.lineHeight) || 28,
        contentLeft,
        boxTop: (contentRect.top - regionRect.top) / s,
        stride,
        anchors,
      };
      setGeo((prev) => (sameData(prev, next) ? prev : next));
    },
    [annotations, layoutKey, regionRef, contentRef, flowRef, scopeRef, compact, stride],
  );
  const regionSize = geo?.region ?? NO_REGION;

  // The current page's margin items (pane space) and every page's pens
  const { placements, pens } = useMemo(() => {
    const items: Placement[] = [];
    const penList: Pen[] = [];
    if (!geo) return { placements: items, pens: penList };
    const { leftLaneRight, rightLaneLeft, boxTop } = geo;
    const regionW = geo.region.w;
    const toRegionX = geo.contentLeft - page * geo.stride;
    const edgeOf = (seg: Seg) => (seg.side === "left" ? seg.edgeL : seg.edgeR);
    /** The current page's segments (one per column), in pane (region) coordinates. */
    const onPage = (segs: Seg[]) =>
      segs
        .filter((g) => g.page === page)
        .map((seg) => ({
          col: seg.col,
          copy: seg !== segs[0],
          box: { ...seg.box, x: seg.box.x + toRegionX, y: seg.box.y + boxTop },
          runs: seg.runs.map((r) => ({ left: r.left + toRegionX, right: r.right + toRegionX, top: r.top + boxTop, bottom: r.bottom + boxTop })),
          column: { left: seg.edgeL + toRegionX, right: seg.edgeR + toRegionX },
          edge: edgeOf(seg) + toRegionX,
          lines: seg.lines,
          side: seg.side,
        }));

    for (const annotation of annotations) {
      const segs = geo.anchors[annotation.id] ?? [];
      for (const g of segs)
        penList.push({ key: `${annotation.id}:${g.col}`, markId: annotation.id, box: g.box, lines: g.lines, runs: g.runs, edge: edgeOf(g), colSide: g.side, shape: shapeOf(annotation.mark, g.lines) });
      // A plain pen mark (no text) has no margin box
      if (!annotation.text) continue;
      for (const m of onPage(segs)) {
        // One scroll column (phones): brackets always on the left gutter
        const side = m.side;
        // Narrow pane (#51): lanes shrink — the default box narrows to the
        // room left (wrapping its text), stays on screen and clear of the
        // edge page-flip strips
        const room = side === "left" ? leftLaneRight - EDGE : regionW - EDGE - rightLaneLeft;
        const laneWidth = Math.min(LANE, Math.max(MIN_W, room));
        items.push({
          annotation,
          key: `${annotation.id}:${m.col}`,
          copy: m.copy,
          shape: shapeOf(annotation.mark, m.lines),
          edge: m.edge,
          runs: m.runs,
          column: m.column,
          box: m.box,
          lines: m.lines,
          colSide: side,
          laneWidth,
          laneCenter: {
            x:
              side === "left"
                ? Math.max(EDGE + laneWidth / 2, leftLaneRight - laneWidth / 2)
                : Math.min(regionW - EDGE - laneWidth / 2, rightLaneLeft + laneWidth / 2),
            y: m.box.y + m.box.h / 2,
          },
        });
      }
    }

    return { placements: items, pens: penList };
  }, [geo, annotations, page]);
  // Every box in these margins, the page's other chapter's too
  const mine: MarginItem[] = marginBoxes
    ? placements.map((p) => ({
        p,
        own: isOwn(p),
        drag: !p.copy && drag?.id === p.annotation.id ? drag : null,
        resize: !p.copy && resize?.id === p.annotation.id ? resize : null,
        size: boxSizes.current.get(p.key) ?? NO_SIZE,
        whole: editingId === p.key,
      }))
    : [];
  const others = useMarginShare(marginBoxes ? region : null, mine);
  const { value: rule, error: ruleError } = useLazyModule(marginLayout, mine.length > 0);
  const margin = rule && geo && mine.length > 0 ? layOut(rule, [...mine, ...others], geo) : null;
  // Wait for the rule, so no box jumps; it can't be had: each at its own line
  const showBoxes = marginBoxes && (!!rule || ruleError != null);
  /** A box and its arrow as shown. */
  const shownBox = (p: Placement) => {
    const at = margin?.shown.get(p.key);
    const route = margin?.routes.get(p.key);
    const size = boxSizes.current.get(p.key) ?? NO_SIZE;
    return { g: geom(p, drag, resize, size.h, at?.y ?? p.laneCenter.y, route?.approach), route, size, lines: at?.lines ?? null };
  };
  const annotationById = new Map(annotations.map((a) => [a.id, a]));
  /** A mark that steps back while the spotlight is on. */
  const receded = (id: string) => {
    if (!spotlight) return false;
    const a = annotationById.get(id);
    return !a || !touchesSpot(spot, a);
  };

  /** Hidden at once when a turn starts; fades back in on the new page. */
  const fade = marginHidden ? "opacity-0" : "opacity-100 transition-opacity duration-200";

  return (
    <>
      {/* Leader arrows render BELOW the text (negative z): the stroke dips
          under the line of words and surfaces in the word spaces. The
          selected reference's wash paints here too — marker behind the text,
          never a layer over it. */}
      {penHost &&
        createPortal(
          <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
            {pens.map((p) => {
              const active = p.markId === activeAnnotationId;
              return (
                <path
                  key={p.key}
                  d={penPath(p.shape, p.box, p.lines, p.runs, p.colSide, p.edge, p.markId.split(":").at(-1) ?? p.markId)}
                  fill="none"
                  stroke={NOTE_INK}
                  strokeWidth={active ? 2.2 : 1.7}
                  strokeOpacity={receded(p.markId) ? SPOT_FADE : undefined}
                  data-spot-dim={receded(p.markId) || undefined}
                  strokeLinecap="round"
                />
              );
            })}
          </svg>,
          penHost,
        )}

      <svg
        aria-hidden
        className={cn("pointer-events-none absolute inset-0 -z-10 h-full w-full overflow-visible", fade)}
      >
        {showBoxes &&
          placements.map((p) => {
            const { g, route } = shownBox(p);
            if (!route && !g.showArrow) return null;
            const tip = route ? arrowTip(p, route.approach, route.level, g) : null;
            const active = p.annotation.id === activeAnnotationId;
            return (
              <path
                key={p.key}
                data-margin-arrow={p.key}
                d={
                  rule && route && tip
                    ? rule.routedPath(g.departX + (g.side === "left" ? LEAVE : -LEAVE), g.cy, route.turnX, route.level, tip.x, tip.y, p.annotation.id)
                    : leaderPath(g.departX, g.departY, g.anchorX, g.anchorY, p.annotation.id, g.approach)
                }
                fill="none"
                stroke={NOTE_INK}
                strokeOpacity={receded(p.annotation.id) ? SPOT_FADE : undefined}
                data-spot-dim={receded(p.annotation.id) || undefined}
                strokeWidth={active ? 2 : 1.6}
                strokeLinecap="round"
              />
            );
          })}
      </svg>

      <div className={cn("pointer-events-none absolute inset-0 z-10", fade, marginHidden && "[&_*]:pointer-events-none!")}>
        {compact && sheet && geo && (
          <sheet.BracketStrips
            edge={geo.contentLeft + (pens[0]?.edge ?? 0)}
            pens={pens.filter((p) => p.shape === "bracket").map((p) => ({ key: p.key, markId: p.markId, top: p.box.y + geo.boxTop, height: p.box.h }))}
          />
        )}
        {showBoxes &&
          placements.map((p) => {
            const active = p.annotation.id === activeAnnotationId;
            const isEditing = editingId === p.key && !!sheet;
            const { g, size, lines } = shownBox(p);
            // Shortened for want of room: whole while pointed at or focused
            const cut = lines !== null && !active;
            const lifted = lines !== null && active;
            const top = lifted ? Math.max(PAGE_AIR + size.h / 2, Math.min(regionSize.h - PAGE_AIR - size.h / 2, g.cy)) : g.cy;
            const dragging = !p.copy && drag?.id === p.annotation.id;
            return (
              <div
                key={p.key}
                ref={measureBox(p.key)}
                data-ink-box
                className={cn("pointer-events-auto absolute -translate-y-1/2", dragging && "select-none", (isEditing || lifted) && "z-30", lifted && "before:absolute before:-inset-x-2.5 before:-inset-y-1.5 before:-z-10 before:rounded-control before:bg-raised before:shadow-lift")}
                style={{
                  left: g.boxLeft,
                  top,
                  width: g.w,
                  textAlign: g.side === "left" ? "right" : "left",
                }}
                onPointerEnter={() => onFocus(p.annotation.id)}
                onPointerLeave={() => !isEditing && onFocus(null)}
                onPointerDown={(e) => {
                  if (isEditing || p.copy || e.button !== 0) return;
                  dragFrom.current = { cx: g.cx, cy: g.cy, px: e.clientX, py: e.clientY };
                  didDrag.current = false;
                }}
                onPointerMove={(e) => {
                  const from = dragFrom.current;
                  if (!from) return;
                  const dx = (e.clientX - from.px) / scaleRef.current;
                  const dy = (e.clientY - from.py) / scaleRef.current;
                  if (!didDrag.current && Math.hypot(dx, dy) < 4) return;
                  // Capture only once it's a drag: capturing on press would
                  // retarget the click to this box and the editor never opens
                  if (!didDrag.current) e.currentTarget.setPointerCapture(e.pointerId);
                  didDrag.current = true;
                  setDrag({
                    id: p.annotation.id,
                    x: Math.min(Math.max(from.cx + dx, g.w / 2), regionSize.w - g.w / 2),
                    y: Math.min(Math.max(from.cy + dy, 12), regionSize.h - 12),
                  });
                }}
                onPointerUp={() => {
                  const from = dragFrom.current;
                  dragFrom.current = null;
                  if (!from) return;
                  if (didDrag.current && drag?.id === p.annotation.id) {
                    const aCX = p.box.x + p.box.w / 2;
                    const aCY = p.box.y + p.box.h / 2;
                    onPlace(p.annotation.id, { offsetX: drag.x - aCX, offsetY: drag.y - aCY });
                  }
                  setDrag(null);
                }}
              >
                {!isEditing &&
                  !p.copy &&
                  (["left", "right"] as const).map((edge) => (
                    <div
                      key={edge}
                      aria-hidden
                      className={`absolute inset-y-0 ${edge === "left" ? "-left-1.5" : "-right-1.5"} w-3 cursor-ew-resize`}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        resizeFrom.current = {
                          edge,
                          px: e.clientX,
                          startW: g.w,
                          // The opposite edge stays pinned so the arrow doesn't jump
                          fixedX: edge === "left" ? g.cx + g.w / 2 : g.cx - g.w / 2,
                        };
                        e.currentTarget.setPointerCapture(e.pointerId);
                      }}
                      onPointerMove={(e) => {
                        const from = resizeFrom.current;
                        if (!from) return;
                        e.stopPropagation();
                        const dx = (e.clientX - from.px) / scaleRef.current;
                        const w = Math.min(
                          Math.max(from.edge === "right" ? from.startW + dx : from.startW - dx, MIN_W),
                          MAX_W,
                        );
                        didDrag.current = true;
                        setResize({
                          id: p.annotation.id,
                          w,
                          cx: from.edge === "right" ? from.fixedX + w / 2 : from.fixedX - w / 2,
                        });
                      }}
                      onPointerUp={(e) => {
                        const from = resizeFrom.current;
                        resizeFrom.current = null;
                        if (!from) return;
                        e.stopPropagation();
                        if (resize?.id === p.annotation.id) {
                          const aCX = p.box.x + p.box.w / 2;
                          const aCY = p.box.y + p.box.h / 2;
                          onPlace(p.annotation.id, {
                            width: resize.w,
                            offsetX: resize.cx - aCX,
                            offsetY: g.cy - aCY,
                          });
                        }
                        setResize(null);
                      }}
                    />
                  ))}
                {isEditing ? (
                  <sheet.AnnotationEditor
                    text={p.annotation.text ?? ""}
                    mark={p.shape}
                    onMark={(mark) => onPlace(p.annotation.id, { mark })}
                    onRemoveText={() => {
                      onEdit(p.annotation.id, null);
                      setEditingId(null);
                    }}
                    onSave={(text) => {
                      onEdit(p.annotation.id, text);
                      setEditingId(null);
                    }}
                    onRemove={() => {
                      onRemove(p.annotation.id);
                      setEditingId(null);
                    }}
                    onCancel={() => setEditingId(null)}
                    onAsNote={(text) => void onContinueAsNote?.(p.annotation, text).then((done) => done && setEditingId(null))}
                  />
                ) : (
                  // A real button (#61): Enter/Space open the editor too
                  <button
                    type="button"
                    data-margin-box={p.annotation.id}
                    title={p.annotation.text ?? undefined}
                    onFocus={() => lines !== null && onFocus(p.annotation.id)}
                    onBlur={() => lines !== null && onFocus(null)}
                    onClick={() => {
                      if (didDrag.current) {
                        didDrag.current = false;
                        return; // a drag, not a click
                      }
                      // One note, one place to edit: a continuation hands over to the
                      // original when it's on this page
                      const original = p.copy && placements.find((o) => !o.copy && o.annotation.id === p.annotation.id);
                      setEditingId(original ? original.key : p.key);
                    }}
                    className={cn(
                      "-mx-1 block w-[calc(100%+0.5rem)] rounded-sm px-1 font-serif text-list leading-snug italic transition-colors hover:bg-wash",
                      p.copy ? "cursor-pointer" : dragging ? "cursor-grabbing" : "cursor-grab",
                      focusRing,
                    )}
                    aria-label={p.copy ? t("reader.annotationContinued", { text: p.annotation.text }) : undefined}
                    style={{
                      // Spotlit elsewhere: steps back by colour, still 4.5:1 (#210)
                      color: receded(p.annotation.id)
                        ? "var(--muted-foreground)"
                        : active
                          ? NOTE_INK_TEXT_ACTIVE
                          : NOTE_INK_TEXT,
                      textAlign: "inherit",
                    }}
                  >
                    {/* Continuation of a span split across columns/pages: marked
                        as such, so it never reads as a second annotation */}
                    <span
                      data-ink-text
                      className="block"
                      style={cut ? { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines, overflow: "hidden" } : undefined}
                    >
                      {p.copy && (
                        <span className="mr-1 font-sans text-meta not-italic">{t("reader.continued")}</span>
                      )}
                      {p.annotation.text}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
      </div>
    </>
  );
}
