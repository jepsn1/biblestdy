import type { ReactNode } from "react";
import { useBarTop } from "../tabs/bar-state";

/**
 * A phone's top of Read (docs/phone-tabs-spec.md): one floating row of capsules
 * 8 under the status bar, no band behind it. The text runs on beneath it, sharp;
 * only the status bar has the page's colour behind it. The error page has the
 * same row. Look: `reader-top` in app.css; its room in the text: `--bar-top`.
 */
export function PhoneTop({ label, children }: { label: string; children: ReactNode }) {
  const bar = useBarTop();
  return (
    <>
      <div aria-hidden className="reader-status" />
      <nav {...bar} aria-label={label} className="reader-top">
        {children}
      </nav>
    </>
  );
}
