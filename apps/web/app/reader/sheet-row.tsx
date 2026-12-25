import { ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { modKey } from "~/components/hint";

/** A row of a panel of rows (More, This chapter), on a Card. */
export function SheetRow({
  icon,
  label,
  hint,
  detail,
  pressed,
  toggle,
  shortcut,
  opensDialog,
  to,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  /** A line of explanation under it. */
  hint?: string;
  /** A count at its end ("4 notes"); under the label when there is no room. */
  detail?: string;
  pressed?: boolean;
  /** An on/off row (`pressed`, a toggle button): drawn as a switch. */
  toggle?: boolean;
  /** Its key, shown with the state ("mod+."; keyboards only). */
  shortcut?: string;
  /** The row opens another panel (aria-haspopup). */
  opensDialog?: boolean;
  /** A link row (a page). */
  to?: string;
  onClick: () => void;
}) {
  const className = "panel-row row-answers";
  const body = (
    <>
      {icon}
      {detail ? (
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-[12px]">
          <span>{label}</span>
          <span className="whitespace-nowrap tabular-nums">{detail}</span>
        </span>
      ) : (
        <span className="flex min-w-0 flex-1 flex-col">
          <span>{label}</span>
          {hint && <span>{hint}</span>}
        </span>
      )}
      {(toggle || shortcut) && (
        <span className="flex shrink-0 flex-col items-end gap-1 text-control text-muted-foreground">
          {/* On/off as a switch, like Single-key shortcuts in Settings (#262
              panel C6: a grey "Hidden" read as a warning, not a setting) */}
          {toggle && <span aria-hidden className="switch-look" data-checked={pressed ? "" : undefined} />}
          {shortcut && <Kbd keys={shortcut} />}
        </span>
      )}
      {(to || opensDialog) && <ChevronRight aria-hidden />}
    </>
  );
  if (to) {
    return (
      <Link to={to} onClick={onClick} className={className}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" aria-pressed={pressed} aria-haspopup={opensDialog ? "dialog" : undefined} onClick={onClick} className={className}>
      {body}
    </button>
  );
}

/** "Ctrl+." / "⌘." as the tooltips write it. */
function Kbd({ keys }: { keys: string }) {
  const [mod, setMod] = useState("Ctrl+");
  useEffect(() => setMod(modKey()), []);
  return <kbd className="font-sans pointer-coarse:hidden">{keys.replace("mod+", mod)}</kbd>;
}
