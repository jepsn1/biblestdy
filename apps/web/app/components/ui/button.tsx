import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "~/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-control font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring active:not-aria-[haspopup]:translate-y-px motion-reduce:active:not-aria-[haspopup]:translate-y-0 disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:active:not-aria-[haspopup]:translate-y-0 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Filled: a page-coloured gap between fill and ring — on Paper the
        // ring IS the fill colour
        default:
          "bg-primary text-primary-foreground hover:bg-primary/80 aria-disabled:hover:bg-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50 aria-disabled:hover:bg-background dark:aria-disabled:hover:bg-input/30",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground aria-disabled:hover:bg-secondary",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-wash-current aria-expanded:text-foreground dark:hover:bg-muted/50 aria-disabled:hover:bg-transparent aria-disabled:hover:text-inherit dark:aria-disabled:hover:bg-transparent",
        // Solid (the delete-account confirm): red text on a red tint was
        // under 4.5:1 once enabled
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 aria-disabled:hover:bg-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        // "Photograph a page" and the paper sheet's main action
        paper:
          "answers-depth rounded-control border-0 forced-colors:border bg-paper-accent text-paper-accent-foreground shadow-accent hover:bg-[color-mix(in_oklch,var(--paper-accent),black_9%)] active:bg-[color-mix(in_oklch,var(--paper-accent),black_16%)] active:shadow-press aria-disabled:bg-paper-accent aria-disabled:shadow-none focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        // Beside it, on the page: a small card (app.css "Depth")
        raised:
          "answers-depth rounded-control border-0 forced-colors:border bg-button shadow-control hover:shadow-lift dark:hover:bg-[color-mix(in_oklch,var(--surface-button),white_4%)] active:bg-[color-mix(in_oklch,var(--surface-button),var(--wash-ink)_9%)] active:shadow-press aria-disabled:shadow-control focus-visible:ring-offset-2 focus-visible:ring-offset-background [&_svg]:text-muted-foreground",
        // On something raised: a fill, no edge of its own
        soft: "answers rounded-control border-0 forced-colors:border bg-wash-fill hover:bg-wash-press active:bg-wash-down aria-disabled:bg-wash-fill",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-meta in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-list in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
        // Notes' sizes: floors in px on every pointer, growing with the text;
        // labels wrap. h-auto also opts out of app.css's 44px touch floor,
        // which would undercut them
        touch:
          "h-auto min-h-[48px] min-w-[48px] max-w-full shrink gap-2 px-4 py-2 text-phone whitespace-normal [&_svg:not([class*='size-'])]:size-5",
        xl: "h-auto min-h-[56px] min-w-[56px] max-w-full shrink gap-2.5 px-5 py-3 text-reading whitespace-normal [&_svg:not([class*='size-'])]:size-5.5",
        door: "h-auto min-h-[72px] w-full shrink justify-start gap-4 px-5 py-4 text-left text-reading whitespace-normal [&_svg:not([class*='size-'])]:size-7",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

// aria-disabled looks disabled but keeps the focus: the handler checks it
function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
