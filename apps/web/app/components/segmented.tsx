import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

/** One of a few, all in view: a groove with the chosen part raised in it.
 * Arrow keys move, Space and Enter pick; pressing the chosen one keeps it.
 *
 * In a wrapping row after a label that grows (`grow-[999]`) it stands at the
 * right; where it doesn't fit there it takes the next line, full width, in
 * equal parts. In a narrow `@container` the icons go first. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  labelledBy,
}: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  labelledBy: string;
}) {
  return (
    <ToggleGroup
      data-slot="toggle-group"
      value={[value]}
      onValueChange={(next) => {
        const picked = next[0] as T | undefined;
        if (picked && picked !== value) onChange(picked);
      }}
      aria-labelledby={labelledBy}
      className={cn(
        "flex max-w-full grow flex-wrap gap-y-[3px] rounded-control bg-track p-[3px] forced-colors:border",
        // Five don't fit beside each other at large text: three and two, not
        // four and one
        options.length > 4 && "*:px-[3px] @max-[14.25rem]:grid @max-[14.25rem]:grid-cols-3",
      )}
    >
      {options.map((o) => (
        <Toggle
          key={o.value}
          value={o.value}
          data-slot="toggle-group-item"
          className="flex min-h-[30px] flex-1 items-center justify-center gap-1.5 rounded-[7px] px-[8px] text-control whitespace-nowrap text-muted-foreground answers-depth outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:bg-wash-press active:text-foreground aria-pressed:bg-button aria-pressed:font-medium aria-pressed:text-foreground aria-pressed:shadow-control @max-[16rem]:[&_svg]:hidden [&_svg]:size-4 [&_svg]:shrink-0"
        >
          {o.icon}
          {o.label}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
