import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "~/lib/utils"

/** A text field: a tint and no line; with focus, its edge. 48 high, 16px text
 * on every screen (iOS zooms into anything smaller). With its label and its
 * error: `TextField`. */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        // The transparent border: the inner half of the focus edge, and a line
        // in forced colours
        "answers h-[max(48px,3rem)] w-full min-w-0 rounded-field border border-transparent bg-wash px-[14px] text-phone text-ellipsis outline-none placeholder:text-muted-foreground placeholder:text-ellipsis hover:bg-wash-current hover:placeholder:text-foreground focus-visible:border-ring focus-visible:bg-transparent focus-visible:inset-ring-1 focus-visible:inset-ring-ring disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Input }
