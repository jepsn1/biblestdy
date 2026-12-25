/** The icon beside the word, the air between them, and at the slot's two ends. */
const ICON = 22;
const GAP = 6;
const PAD = 8;
/** An icon alone is never narrower than this. */
export const MIN_SLOT = 48;

/**
 * How the current tab's word is set: beside its icon at 14 (13 on a small phone),
 * with large text up to 16 where there is room, taking what the two other icons
 * can spare. A word too long for that ("Indstillinger" on a small phone) stands
 * under the icon, small, never cut.
 */
export function wordFit({ row, narrow, perPx, rem }: { /** Width inside the capsule. */ row: number; /** Below 360 wide. */ narrow: boolean; /** The word's width at 1px. */ perPx: number; /** The root font size: 16 = 100%. */ rem: number }): {
  size: number;
  under: boolean;
} {
  const slot = row - 2 * MIN_SLOT;
  const base = narrow ? 13 : 14;
  const most = (slot - ICON - GAP - 2 * PAD) / perPx;
  if (most >= base) return { size: Math.floor(Math.min(16, (base * rem) / 16, most) * 10) / 10, under: false };
  return { size: 12 * perPx <= slot - 2 * PAD ? 12 : 11, under: true };
}
