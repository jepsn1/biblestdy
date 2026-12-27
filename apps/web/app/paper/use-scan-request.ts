import type { PaperReading } from "@biblestdy/shared";
import { useEffect, useState, useSyncExternalStore } from "react";
import { asks } from "./ask-phone";
import { usePaperStatus } from "./open-paper";
import { NOTHING_MS, pillOf, type PhoneAsk, type Pill } from "./pill-state";

/** What this tab asked the phone for, for this note, and what is said about
 * it now; null: nothing. */
export function useScanRequest(noteId: string, readings: readonly PaperReading[]): { ask: PhoneAsk; pill: Pill } | null {
  const all = useSyncExternalStore(asks.subscribe, asks.all, asks.all);
  const notifies = usePaperStatus()?.notifies === true;
  const ask = all.find((a) => a.noteId === noteId);
  // "Nothing there?" comes with time alone
  const [, tick] = useState(0);
  const askedAt = ask?.askedAt;
  useEffect(() => {
    if (askedAt === undefined) return;
    const timer = window.setTimeout(() => tick((n) => n + 1), Math.max(0, askedAt + NOTHING_MS - Date.now()) + 50);
    return () => window.clearTimeout(timer);
  }, [askedAt]);
  useEffect(() => () => asks.left(noteId), [noteId]);
  return ask ? { ask, pill: pillOf(ask, readings, notifies, Date.now()) } : null;
}
