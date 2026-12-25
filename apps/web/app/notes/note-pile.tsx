/** The notes on one line of the index, as a small pile: one sheet, two, or
 * more. The number stands beside it in words. */
export function NotePile({ count }: { count: number }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" className="size-6 shrink-0 text-muted-foreground">
      <rect x="2" y="7" width="13" height="16" rx="2.5" fill="currentColor" stroke="none" opacity="0.24" />
      <path d="M5.5 12h6M5.5 15h6M5.5 18h3.5" strokeWidth="1.5" opacity="0.85" />
      {/* The edges of those under it */}
      {count > 1 && <path d="M7 4h8.5A2.5 2.5 0 0 1 18 6.5V18" strokeWidth="1.75" opacity="0.5" />}
      {count > 2 && <path d="M11 1h7.5A2.5 2.5 0 0 1 21 3.5V14" strokeWidth="1.75" opacity="0.32" />}
    </svg>
  );
}
