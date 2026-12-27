import type { PaperReading, ScanRequest } from "@biblestdy/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { dismissNotice, postNotice } from "~/lib/notices";
import { holdUpdates } from "~/lib/ota-hold";
import { choosePhotos, isChoosing, stopChoosing } from "./camera";
import { deviceHeldPages } from "./held-pages";
import { PAPER_READINGS_KEY, usePaperRequest } from "./open-paper";
import { paperApi } from "./paper-api";
import { PhoneScanView } from "./phone-scan";
import { phoneScanApi } from "./phone-scan-api";
import { phoneScan, type PhoneScan } from "./phone-scan-state";
import { prepareImage } from "./prepare-image";
import { useWaitingScan } from "./use-waiting-scan";

let openId: string | null = null;
/** The view sends this reading's pages itself. */
export const isPhoneScanOpen = (readingId: string) => openId === readingId;

/** On a phone: finds out that a computer waits for pages, and shows the view. */
export function PhoneScanHost({
  userId,
  readings,
  onReading,
}: {
  userId: string;
  readings: readonly PaperReading[];
  onReading: (reading: PaperReading) => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const sheetOpen = usePaperRequest() !== null;
  /** `open` false: on its way out. */
  const [shown, setShown] = useState<{ scan: PhoneScan; open: boolean } | null>(null);
  const live = useRef<PhoneScan | null>(null);
  /** Tapped while pages for another note were not sent yet: it comes after. */
  const queued = useRef<string | ScanRequest | null>(null);
  const line = useRef<number | null>(null);
  const dropLine = () => {
    if (line.current !== null) dismissNotice(line.current);
    line.current = null;
  };

  const leave = useCallback(() => {
    const scan = live.current;
    if (!scan) return;
    live.current = openId = null;
    stopChoosing();
    const asked = scan.asked();
    if (asked) watch.current?.seen(asked);
    scan.leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a ref
  }, []);

  /** The view for this request; the one that is open already stays. */
  function show(from: string | ScanRequest): PhoneScan | null {
    dropLine();
    const id = typeof from === "string" ? from : from.id;
    const now = live.current;
    if (now) {
      const { view } = now.getState();
      if (now.id === id && view !== "over") return now;
      if (now.id !== id && (view === "pages" || view === "sending" || view === "retake")) {
        queued.current = from;
        return null;
      }
      leave();
    }
    const scan = phoneScan(
      {
        api: paperApi,
        requests: phoneScanApi,
        held: deviceHeldPages,
        userId,
        prepare: prepareImage,
        uuid: () => crypto.randomUUID(),
        holdUpdates,
        choose: choosePhotos,
        visible: () => document.visibilityState === "visible",
        onReading,
        onSent: () => void qc.invalidateQueries({ queryKey: PAPER_READINGS_KEY }),
        onOther: (other) => live.current === scan && show(other),
      },
      from,
    );
    live.current = scan;
    openId = scan.id;
    setShown({ scan, open: true });
    return scan;
  }

  const close = useCallback(() => {
    leave();
    setShown((s) => s && { ...s, open: false });
  }, [leave]);

  const watch = useWaitingScan({
    onOpen: show,
    onView: show,
    onLine(request) {
      if (live.current?.id === request.id) return;
      line.current = postNotice("page", {
        kind: "info",
        message: t("phoneScan.waiting"),
        // The camera at once, in this tap; closed again, the view is there
        action: { label: t("phoneScan.scan"), run: () => show(request)?.scan() },
      });
    },
    onNone: dropLine,
    occupied: () => sheetOpen || isChoosing(),
  });

  useEffect(() => leave, [leave]);

  // Sent and put away: done. Else it goes on where it was
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") live.current?.wake();
      else if (live.current?.getState().view === "sent") close();
    };
    const onOnline = () => live.current?.wake();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [close]);

  // Sent, and a page couldn't be read: said while the paper is still in hand
  useEffect(() => {
    const scan = live.current;
    const own = scan && scan.getState().view === "sent" && readings.find((r) => r.id === scan.id);
    if (own) scan.sync(own);
  }, [readings]);

  if (!shown) return null;
  return (
    <PhoneScanView
      key={shown.scan.id}
      scan={shown.scan}
      open={shown.open}
      onClose={close}
      onClosed={() => {
        setShown((s) => (s?.open ? s : null));
        const next = queued.current;
        queued.current = null;
        if (next) show(next);
      }}
    />
  );
}
