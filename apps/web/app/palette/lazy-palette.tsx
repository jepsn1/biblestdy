import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useHighlightFilter } from "~/lib/highlight-filter";
import { postNotice } from "~/lib/notices";
import { lazyModule, useLazyModule, whenIdle } from "~/lib/lazy-module";
import { useTabPhone } from "../tabs/bar-state";
import type { ReaderActions } from "./commands";
import { OPEN_PALETTE, palette, startTypeahead, takeTypeahead } from "./open-palette";
import { takeAsk } from "./reader-ask";

const filterNotice = lazyModule(() => import("./filter-notice"));

/**
 * The command palette, code-split (M8). Its chunk comes in once the reader is
 * idle (or on hover/focus of the nav's trigger), and the palette then mounts
 * closed, as before — so ⌘K is instant. Keys typed right after ⌘K are kept
 * (type-ahead, open-palette.ts) until its input has focus; opened before the
 * chunk is here, Esc cancels and a failed download says so.
 *
 * On a phone (below 640) there is no dialog: every way to open it leads to the
 * Search page, and this does what that page asked of the reader.
 */
export function LazyCommandPalette({
  open,
  onOpenChange,
  reader,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reader: ReaderActions;
}) {
  const { t } = useTranslation();
  // A dialog opened wide stays one until it closes, however narrow it gets
  const narrow = useTabPhone();
  const [kept, setKept] = useState(false);
  const dialog = open && (kept || !narrow);
  if (dialog !== kept) setKept(dialog);
  const phone = narrow && !dialog;
  const navigate = useNavigate();
  const [idle, setIdle] = useState(false);
  useEffect(() => whenIdle(() => setIdle(true)), []);
  const { value: mod, error, retry } = useLazyModule(palette, !phone && (idle || open));
  useEffect(() => {
    if (!phone || !open) return;
    onOpenChange(false);
    navigate("/search", { state: { typing: true } });
  }, [phone, open, onOpenChange, navigate]);

  // Once the reader's own listeners are up
  const latest = useRef(reader);
  latest.current = reader;
  useEffect(() => {
    const id = window.setTimeout(() => takeAsk()?.(latest.current));
    return () => window.clearTimeout(id);
  }, []);
  const filtered = useHighlightFilter() !== null;
  const { value: line } = useLazyModule(filterNotice, phone && filtered);

  // Synchronously with the open (before any render), so no key slips past
  useEffect(() => {
    window.addEventListener(OPEN_PALETTE, startTypeahead);
    return () => {
      window.removeEventListener(OPEN_PALETTE, startTypeahead);
      takeTypeahead();
    };
  }, []);
  useEffect(() => {
    if (!open) takeTypeahead();
  }, [open]);

  // Cold start: Esc while the chunk downloads cancels the open
  useEffect(() => {
    if (!open || mod || phone) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onOpenChange(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, mod, phone, onOpenChange]);

  // A download that failed while closed (idle preload) is retried on open;
  // one that fails while open says so — with a reload, in case a deploy
  // renamed the chunk — and closes
  const failedWhileClosed = useRef(false);
  useEffect(() => {
    if (!error) return;
    if (!open) {
      failedWhileClosed.current = true;
      return;
    }
    if (failedWhileClosed.current) {
      failedWhileClosed.current = false;
      retry();
      return;
    }
    postNotice("page", {
      kind: "error",
      message: t("palette.loadFailed"),
      action: { label: t("note.reloadPage"), run: () => window.location.reload() },
    });
    onOpenChange(false);
    retry(); // a later open tries the download again
  }, [error, open, onOpenChange, retry, t]);

  if (phone) return line && filtered ? <line.FilterNotice /> : null;
  if (!mod) return null;
  return <mod.CommandPalette open={open} onOpenChange={onOpenChange} reader={reader} />;
}
