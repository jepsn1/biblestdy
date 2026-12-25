import type { PaperPhoto } from "@biblestdy/shared";
import { Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { ScrollArea } from "~/components/ui/scroll-area";
import { cn } from "~/lib/utils";
import { usePhoto } from "./use-photo";
import { baseWidth, clampZoom, larger, scrollFor, smaller, type Box } from "./zoom";

/** Looking closer at a photo: its zoom, for the buttons and the picture. */
export function useZoom(photo: PaperPhoto, fit: "page" | "width") {
  const viewport = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const base = baseWidth(fit, box, photo);

  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const measure = () => setBox({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Another page starts at its top, as large as it fits
  useEffect(() => {
    setZoom(1);
    viewport.current?.scrollTo(0, 0);
  }, [photo.id]);

  /** Where to scroll once the new size is laid out. */
  const next = useRef<{ left: number; top: number } | null>(null);
  const now = useRef({ zoom, base, box, photo });
  useLayoutEffect(() => {
    now.current = { zoom, base, box, photo };
    if (next.current) viewport.current?.scrollTo(next.current);
    next.current = null;
  });
  /** `at`: the point that stays put (px in the box); the middle by default. */
  const zoomTo = useCallback((change: (zoom: number) => number, at?: { x: number; y: number }) => {
    const el = viewport.current;
    const { zoom, base, box, photo } = now.current;
    const to = clampZoom(change(zoom), base, box, photo);
    if (!el || to === zoom) return;
    const { x, y } = at ?? { x: box.width / 2, y: box.height / 2 };
    next.current = { left: scrollFor(el.scrollLeft, x, to / zoom), top: scrollFor(el.scrollTop, y, to / zoom) };
    setZoom(to);
  }, []);

  // Two fingers, or a trackpad's pinch (a wheel with ctrl). One finger
  // scrolls as anywhere. Not passive: the page itself must not zoom
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    let from: { apart: number; zoom: number } | null = null;
    const fingers = (e: TouchEvent) => {
      const [a, b] = [e.touches[0]!, e.touches[1]!];
      const { left, top } = el.getBoundingClientRect();
      return {
        apart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        at: { x: (a.clientX + b.clientX) / 2 - left, y: (a.clientY + b.clientY) / 2 - top },
      };
    };
    const onStart = (e: TouchEvent) => {
      from = e.touches.length === 2 ? { apart: fingers(e).apart, zoom: now.current.zoom } : null;
    };
    const onMove = (e: TouchEvent) => {
      if (!from || e.touches.length !== 2) return;
      e.preventDefault();
      const { apart, at } = fingers(e);
      const to = (from.zoom * apart) / from.apart;
      zoomTo(() => to, at);
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const { left, top } = el.getBoundingClientRect();
      zoomTo((z) => z * Math.exp(-e.deltaY / 200), { x: e.clientX - left, y: e.clientY - top });
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchend", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchend", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("wheel", onWheel);
    };
  }, [zoomTo]);

  return {
    viewport,
    width: base * zoom,
    canGrow: clampZoom(larger(zoom), base, box, photo) > zoom,
    canShrink: clampZoom(smaller(zoom), base, box, photo) < zoom,
    grow: () => zoomTo(larger),
    shrink: () => zoomTo(smaller),
  };
}
export type Zoom = ReturnType<typeof useZoom>;

/** A button on that bar: 48px to a finger, lower for a mouse. */
export const QUIET = "px-1.5 pointer-fine:min-h-[40px]";

/** The photo at its zoom; larger than its box it scrolls. */
export function PhotoView({ photo, zoom, alt, className }: { photo: PaperPhoto; zoom: Zoom; alt: string; className?: string }) {
  const { t } = useTranslation();
  const { url, failed, retry } = usePhoto(photo.id);
  return (
    <ScrollArea orientation="both" viewportRef={zoom.viewport} className={cn("min-h-0 min-w-0", className)} viewportClassName="overscroll-contain">
      <div className="flex min-h-full w-max min-w-full items-center justify-center">
        {failed ? (
          <div role="alert" className="flex max-w-xs flex-col items-center gap-3 p-6 text-center text-phone">
            <p>{t("paper.photo.failed")}</p>
            <Button variant="outline" size="touch" onClick={retry}>
              {t("paper.photo.retry")}
            </Button>
          </div>
        ) : url ? (
          <img src={url} alt={alt} draggable={false} className="block max-w-none select-none" style={{ width: zoom.width, aspectRatio: `${photo.width} / ${photo.height}` }} />
        ) : (
          <p role="status" className="p-6 text-phone text-muted-foreground">
            {t("paper.photo.loading")}
          </p>
        )}
      </div>
    </ScrollArea>
  );
}

/** `quiet`: words alone, for the bar under a photo that shares the screen. */
export function ZoomButtons({ zoom, quiet = false }: { zoom: Zoom; quiet?: boolean }) {
  const { t } = useTranslation();
  if (quiet)
    return (
      <>
        <Button variant="ghost" size="touch" className={QUIET} aria-disabled={!zoom.canShrink} onClick={zoom.shrink}>
          {t("paper.photo.smaller")}
        </Button>
        <Button variant="ghost" size="touch" className={QUIET} aria-disabled={!zoom.canGrow} onClick={zoom.grow}>
          {t("paper.photo.larger")}
        </Button>
      </>
    );
  return (
    <>
      <Button variant="outline" size="touch" className="px-3" aria-disabled={!zoom.canShrink} onClick={zoom.shrink}>
        <Minus aria-hidden />
        {t("paper.photo.smaller")}
      </Button>
      <Button variant="outline" size="touch" className="px-3" aria-disabled={!zoom.canGrow} onClick={zoom.grow}>
        <Plus aria-hidden />
        {t("paper.photo.larger")}
      </Button>
    </>
  );
}
