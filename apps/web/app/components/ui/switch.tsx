import { Switch as SwitchPrimitive } from "@base-ui/react/switch"
import { cn } from "~/lib/utils"

/** On or off. The look is `switch-look` (app.css): a row that is itself the
 * toggle button draws the same switch with
 * `<span aria-hidden className="switch-look" data-checked={on ? "" : undefined} />`. */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        // ::after: 48 high to press
        "switch-look after:absolute after:-inset-x-2 after:-inset-y-[14px]",
        className
      )}
      {...props}
    />
  )
}

export { Switch }
