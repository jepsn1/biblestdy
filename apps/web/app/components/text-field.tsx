import { useId, type ComponentProps, type ReactNode } from "react";
import { Input } from "~/components/ui/input";
import { cn } from "~/lib/utils";

/** A field in a form: its label over it, its error under it. The error is read
 * out and tied to the field; the field itself doesn't turn red. */
export function TextField({
  label,
  error,
  id,
  className,
  "aria-describedby": describedBy,
  ...props
}: Omit<ComponentProps<typeof Input>, "id"> & {
  label: ReactNode;
  error?: ReactNode;
  id?: string;
  /** On the whole, not the field. */
  className?: string;
}) {
  const own = useId();
  const field = id ?? own;
  const problem = `${field}-error`;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={field} className="label">
        {label}
      </label>
      <Input {...props} id={field} aria-describedby={cn(describedBy, error && problem) || undefined} />
      {error && (
        <p role="alert" id={problem} className="text-control text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
