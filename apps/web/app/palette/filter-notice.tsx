import { HIGHLIGHT_COLORS } from "@biblestdy/shared";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { announce } from "~/lib/announce";
import { isShown, setHighlightFilter, useHighlightFilter } from "~/lib/highlight-filter";
import { useColorName } from "~/lib/highlight-labels";
import { dismissNotice, postNotice, useNotice } from "~/lib/notices";
import "../locales/search";
import { useTabBarHidden } from "../tabs/bar-state";
import { noticeStep } from "./filter-notice-step";

/**
 * In Read on a phone, while one colour is brought out: "Only blue in
 * full · Show all colours" on the message line over the tabs. It gives
 * way to any other message and comes back after it; closed with ×, it stays away
 * until the filter changes or Read is opened again (the This chapter drawer
 * keeps the way back).
 */
export function FilterNotice() {
  const { t } = useTranslation();
  const { name } = useColorName();
  const filter = useHighlightFilter();
  const covered = useTabBarHidden(); // an open note takes the page's messages
  const shown = useNotice("page")?.id ?? null;
  const mine = useRef<number | null>(null);
  const last = useRef<number | null>(null);

  const closed = useRef(false);

  useEffect(() => {
    closed.current = false;
  }, [filter]);
  useEffect(() => {
    mine.current = null;
    if (!filter || covered) return;
    return () => {
      if (mine.current !== null) dismissNotice(mine.current);
    };
  }, [filter, covered]);

  useEffect(() => {
    const step = noticeStep({ on: !!filter && !covered, shown, mine: mine.current, last: last.current, closed: closed.current });
    last.current = shown;
    if (step === "closed") closed.current = true;
    if (step !== "post" || !filter) return;
    const color = HIGHLIGHT_COLORS.filter((c) => isShown(filter, c)).map(name).join(", ");
    mine.current = postNotice("page", {
      kind: "info",
      message: t("searchPage.colourOn", { color }),
      action: {
        label: t("searchPage.showAllColours"),
        run: () => {
          setHighlightFilter(null);
          announce(t("colourKey.showingAll"));
        },
      },
    });
  }, [filter, covered, shown, t, name]);

  return null;
}
