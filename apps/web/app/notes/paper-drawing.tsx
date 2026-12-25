import { cn } from "~/lib/utils";

/** A sheet of paper with one ink stroke on it, in the current colour. */
export function PaperDrawing({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 150" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" className={cn("shrink-0", className)}>
      {/* The page under it, then the page with its turned corner */}
      <path d="M22 18 14 20.5l25 120 60-12.5" strokeWidth="1.5" opacity="0.55" />
      <path d="M24 10h58l22 22v100H24z" strokeWidth="2" />
      <path d="M82 10v22h22" strokeWidth="2" />
      {/* Ruled lines waiting for words */}
      <path d="M36 82h56M36 98h56M36 114h34" strokeWidth="1.25" opacity="0.5" />
      <path d="M36 60c5-14 11-16 11-7s-6 14-1 12 8-13 13-13-1 13 4 12 7-11 11-11 0 10 4 10 8-5 14-7" strokeWidth="3.25" />
    </svg>
  );
}
