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
  className,
  ...props
}: Omit<ComponentProps<"div">, "onChange" | "children"> & {
  value: string;
  onChange: (value: string) => void;
  /** Its name, also shown while it is empty. */
  label: string;
  /** The cross, read out. */
  clearLabel: string;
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
        }}
        placeholder={label}
        autoComplete="off"
        className={cn("answers h-[max(48px,3rem)] rounded-field border-transparent bg-wash pr-[10px] pl-[calc(1.25rem+24px)] text-phone text-ellipsis placeholder:text-ellipsis hover:bg-wash-current hover:placeholder:text-foreground focus-visible:bg-raised md:text-phone dark:bg-wash dark:hover:bg-wash-current dark:focus-visible:bg-raised [&::-webkit-search-cancel-button]:hidden", value && "pr-[48px]")}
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
