import { useEffect, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";

/* The search field on a phone, for the full-screen dialog and the Search page. */

/**
 * Phone pan guard (spec 6): iOS pans the visual viewport while the keyboard is
 * up; only the list may move, and only while it can scroll that way. A drag on
 * the list (>10px) drops the keyboard.
 */
export function useDragDropsKeyboard(on: boolean, viewportRef: RefObject<HTMLDivElement | null>, inputRef: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    if (!on) return;
    let startY = 0;
    let lastY = 0;
    const onStart = (e: TouchEvent) => {
      startY = lastY = e.touches[0]?.clientY ?? 0;
    };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return; // pinch zoom stays free
      const y = e.touches[0].clientY;
      const dy = y - lastY;
      lastY = y;
      const target = e.target as Element | null;
      if (target?.closest?.("input")) return;
      const vp = viewportRef.current;
      if (vp && target && vp.contains(target)) {
        if (Math.abs(y - startY) > 10 && document.activeElement === inputRef.current) inputRef.current?.blur();
        const canUp = vp.scrollTop > 0;
        const canDown = vp.scrollTop + vp.clientHeight < vp.scrollHeight - 1;
        if ((dy > 0 && canUp) || (dy < 0 && canDown) || dy === 0) return;
      }
      if (e.cancelable) e.preventDefault();
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
    };
  }, [on, viewportRef, inputRef]);
}

/** The full placeholder only where it fits the field (large text, 320px): else
 * just "Søg". `mounted`: what says that the field is there. */
export function useShortHint(on: boolean, inputRef: RefObject<HTMLInputElement | null>, mounted?: unknown): boolean {
  const { t } = useTranslation();
  const [shortHint, setShortHint] = useState(false);
  useEffect(() => {
    const el = inputRef.current;
    if (!on || !el || typeof ResizeObserver === "undefined") return;
    const ctx = document.createElement("canvas").getContext("2d");
    const check = () => {
      const cs = getComputedStyle(el);
      if (!ctx) return;
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const room = el.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      setShortHint(ctx.measureText(t("palette.placeholder")).width > room);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [on, mounted, inputRef, t]);
  return shortHint;
}
