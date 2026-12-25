import { useId } from "react";
import { cn } from "~/lib/utils";
import "./paper-drawing.css";

/**
 * Two sheets of paper, a line of ink on the top one: what a photo is taken
 * of. Its foot is cut off by what it stands in. `className` gives the width
 * as `[--w:…]`.
 */
export function PaperDrawing({
  onAccent = false,
  onPick,
  className,
}: {
  /** On the filled button. */
  onAccent?: boolean;
  /** A click on it does what the button beside it does; that one is for
   * keyboards and screen readers. */
  onPick?: () => void;
  className?: string;
}) {
  const id = useId();
  return (
    <span
      aria-hidden
      data-on-accent={onAccent || undefined}
      data-stir={onPick && ""}
      onClick={onPick}
      className={cn("paper-sheets relative block", onPick ? "pointer-events-auto cursor-pointer" : "pointer-events-none", className)}
    >
      <span className="paper-under" />
      <svg viewBox="0 0 184 340" fill="none" className="paper-top">
        <defs>
          <linearGradient id={`${id}a`} x1="0" y1="0" x2="0.5" y2="1">
            <stop style={{ stopColor: "var(--sheet)" }} />
            <stop offset="1" style={{ stopColor: "var(--sheet-low)" }} />
          </linearGradient>
          <linearGradient id={`${id}f`} x1="0" y1="1" x2="1" y2="0">
            <stop style={{ stopColor: "var(--sheet-fold)" }} />
            <stop offset="0.6" style={{ stopColor: "var(--sheet-low)" }} />
          </linearGradient>
        </defs>
        <path d="M5 .5h138L183.5 41v294a5 5 0 0 1-5 5H5a5 5 0 0 1-5-5V5.5a5 5 0 0 1 5-5z" fill={`url(#${id}a)`} style={{ stroke: "var(--sheet-edge)" }} />
        <path d="M143 .5V36a5 5 0 0 0 5 5h35.5z" fill={`url(#${id}f)`} style={{ stroke: "var(--sheet-edge)" }} strokeLinejoin="round" />
        <path d="M24 114h136M24 142h136M24 170h136M24 198h136M24 226h136M24 254h136M24 282h136M24 310h136" style={{ stroke: "var(--sheet-rule)" }} strokeWidth="1.5" />
        <path
          d="M26 72c6-19 15-22 15-10s-8 20-2 17 11-19 18-19-1 19 6 17 9-15 15-15 0 13 6 13 9-10 14-11-1 11 4 11 12-6 20-8"
          style={{ stroke: "var(--sheet-ink)" }}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
