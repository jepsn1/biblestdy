import type { ComponentProps } from "react";
import { Link } from "react-router";
import { cn, focusRing } from "~/lib/utils";

const LOOK = "answers bg-wash-fill font-medium text-foreground hover:bg-wash-press active:bg-wash-down";

const KIND = {
  /** A topic: round, 48px. */
  topic: "inline-flex min-h-12 min-w-12 max-w-full items-center justify-center rounded-full px-4.5 text-phone break-words",
  /** A verse: 32px to the eye, 48px to the finger. */
  verse:
    "relative inline-flex min-h-8 max-w-full min-w-12 items-center justify-center rounded-chip px-2.5 break-words text-control tabular-nums after:absolute after:-inset-x-0.5 after:-inset-y-2 after:content-['']",
};

type ChipProps = { kind?: keyof typeof KIND } & (
  | ({ to: string } & Omit<ComponentProps<typeof Link>, "to">)
  | ({ to?: undefined } & ComponentProps<"button">)
);

/** A small thing to press in a row of its kind: a link with `to`, else a
 * button. Fill, press, down: one step at a time. */
export function Chip({ kind = "topic", className, ...props }: ChipProps) {
  const look = cn(LOOK, KIND[kind], focusRing, className);
  return props.to !== undefined ? <Link {...props} className={look} /> : <button type="button" {...props} className={look} />;
}

/** A topic with a cross: two chips in one shape. Each half carries its own
 * fill, so a tint under the pointer replaces it. */
export function SplitChip({ children, cut, ...props }: { cut: ComponentProps<"button"> } & Omit<Extract<ChipProps, { to: string }>, "kind">) {
  return (
    <span className="inline-flex max-w-full items-stretch">
      <Link {...props} className={cn(LOOK, "inline-flex min-h-12 min-w-0 items-center rounded-l-full pr-1 pl-4.5 text-phone break-words", focusRing)}>
        {children}
      </Link>
      <button type="button" {...cut} className={cn(LOOK, "inline-flex w-12 shrink-0 items-center justify-center rounded-r-full text-muted-foreground hover:text-destructive", focusRing)} />
    </span>
  );
}
