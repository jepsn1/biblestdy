import type { ComponentProps } from "react";
import { cn } from "~/lib/utils";

/** The sheet a group of rows lies on, 8px round them (rows bring 12 more, so
 * text stands 20 from its edge). One per group, never one per row. `ul` for a
 * list. */
export function Card({ as: Tag = "div", className, ...props }: ({ as?: "div" } & ComponentProps<"div">) | ({ as: "ul" } & ComponentProps<"ul">)) {
  const Element = Tag as "div";
  return <Element className={cn("flex flex-col surface-card p-[8px]", className)} {...(props as ComponentProps<"div">)} />;
}
