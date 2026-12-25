import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "~/components/ui/input";
import { cn, focusRing } from "~/lib/utils";
import "../locales/sign-in";

/** A password: `TextField` with an eye at its end. Pasting and password
 * managers work: nothing is blocked, and `autoComplete` must say whether it is
 * the current one or a new one. */
export function PasswordField({
  label,
  hint,
  error,
  ...props
}: Omit<ComponentProps<typeof Input>, "id" | "type" | "autoComplete"> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  autoComplete: "current-password" | "new-password";
}) {
  const { t } = useTranslation();
  const id = useId();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <Input
          {...props}
          id={id}
          type={shown ? "text" : "password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby={cn(hint && `${id}-hint`, error && `${id}-error`) || undefined}
          className="pr-[52px]"
        />
        <button
          type="button"
          aria-label={t(shown ? "signin.hide" : "signin.show")}
          onClick={() => setShown(!shown)}
          className={cn(
            "absolute inset-y-0 right-0 flex w-[48px] items-center justify-center rounded-field text-muted-foreground answers hover:text-foreground active:text-foreground",
            focusRing,
          )}
        >
          <Icon aria-hidden className="size-5" />
        </button>
      </div>
      {error ? (
        <p role="alert" id={`${id}-error`} className="text-control text-destructive">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-control text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
