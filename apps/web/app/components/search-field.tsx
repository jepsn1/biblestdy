import { Search, X } from "lucide-react";
import { useId, useRef, type ComponentProps } from "react";
import { Input } from "~/components/ui/input";
import { cn, focusRing } from "~/lib/utils";

/** The search over a list. Escape or the cross clears it. */
export function SearchField({
  value,
  onChange,
  label,
  clearLabel,
  onEnter,
  className,
  ...props
}: Omit<ComponentProps<"div">, "onChange" | "children"> & {
  value: string;
  onChange: (value: string) => void;
  /** Its name, also shown while it is empty. */
  label: string;
  /** The cross, read out. */
  clearLabel: string;
  /** Enter, "Go" on a phone's keyboard. False: there was nowhere to go, and
   * the keyboard goes down. */
  onEnter?: () => boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div {...props} className={cn("relative rounded-field", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-[14px] size-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={input}
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) onChange("");
          if (e.key === "Enter" && onEnter && !e.nativeEvent.isComposing && !onEnter()) e.currentTarget.blur();
        }}
        placeholder={label}
        autoComplete="off"
        enterKeyHint={onEnter && "go"}
        className={cn("pr-[10px] pl-[calc(1.25rem+24px)] focus-visible:bg-raised [&::-webkit-search-cancel-button]:hidden", value && "pr-[48px]")}
      />
      {value && (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
          className={cn("absolute inset-y-0 right-0 flex w-[48px] items-center justify-center rounded-field text-muted-foreground answers hover:text-foreground", focusRing)}
        >
          <X aria-hidden className="size-5" />
        </button>
      )}
    </div>
  );
}
