/** More than this looks the same: a thick pile. */
const MOST = 12;

/** A pile of pages seen from the side: a hairline per note. The number stands
 * beside it in words. */
export function PageEdges({ count }: { count: number }) {
  return (
    <span aria-hidden className="flex h-[22px] shrink-0 items-end gap-[3px]">
      {Array.from({ length: Math.min(count, MOST) }, (_, i) => (
        // Pages never lie quite level
        <span key={i} className="w-[1.5px] rounded-full bg-passage" style={{ height: 22 - ((i * 5) % 7) * 0.7 }} />
      ))}
    </span>
  );
}
