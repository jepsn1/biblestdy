import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/** The type scale's size names (app.css, #66). Without them tailwind-merge
 * reads `text-meta` as a colour and drops it next to `text-muted-foreground`. */
export const TYPE_SCALE = ["meta", "list", "control", "phone", "reading", "lead", "title", "display", "hero"]

/** …and the depth tokens (app.css "Depth"), for the same reason. */
const SHADOWS = ["rest", "control", "lift", "press", "dock", "float", "accent", "accent-lift", "danger"]
const RADII = ["chip", "control", "field", "card"]

const twMerge = extendTailwindMerge({ extend: { theme: { text: TYPE_SCALE, shadow: SHADOWS, radius: RADII } } })

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Shared keyboard focus ring (#61) for raw inputs/textareas/buttons that
 * drop the browser outline — same look as the shadcn Input/Button. 2px of
 * the opaque --ring token: ≥ 3:1 on every theme (WCAG 1.4.11). */
export const focusRing =
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"

/** Text fields (inputs, textareas): the field's own edge is the indicator —
 * its border turns --ring and thickens inward to 2px. Fields match
 * :focus-visible on click and on programmatic focus too, so an outer ring
 * would frame every field you click; an edge reads as the field, not a box. */
export const focusField =
  "focus-visible:outline-none focus-visible:border-ring focus-visible:inset-ring-1 focus-visible:inset-ring-ring"

/** Borderless fields set as text (the note title): a ruled underline. */
export const focusTitle =
  "focus-visible:outline-none focus-visible:shadow-[inset_0_-2px_0_var(--ring)]"
