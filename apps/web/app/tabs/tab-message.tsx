import { NoticeLine } from "~/components/inline-notice";
import { mountPlace, useNotice } from "~/lib/notices";
import { useEffect } from "react";

/**
 * A phone's one message line (Undo, errors, "Your page is ready"), on every tab:
 * the "page" place of lib/notices, floating 8 above the row, or above the
 * keyboard. Under an open note it is away and messages go to the note. A page's
 * own `<InlineNotice place="page">` steps aside for it.
 */
export function TabMessage({ keyboard }: { keyboard: number | null }) {
  const notice = useNotice("page");
  useEffect(() => mountPlace("page"), []);
  return (
    <NoticeLine
      notice={notice}
      closable
      className="tab-message"
      lineClassName="surface-card min-h-[48px] flex-nowrap justify-start gap-x-1 rounded-field py-[6px] pr-[4px] pl-[16px] text-left text-pretty"
      focusAfter={() => document.querySelector<HTMLElement>("[data-tab][aria-current]")}
      style={keyboard === null ? undefined : { bottom: keyboard + 8 }}
    />
  );
}
