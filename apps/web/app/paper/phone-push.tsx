import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { isNativeShell } from "~/lib/api-base";
import { bookLocale } from "~/lib/book-name";
import { holdUpdates } from "~/lib/ota-hold";
import { usePaperStatus } from "./open-paper";
import { checkScanRequests, openPhoneScan } from "./waiting-scan";

type Push = typeof import("~/lib/phone-push");
const load = (): Promise<Push> => import("~/lib/phone-push");

/** An app update may start as the app comes forward: a tap goes before it,
 * until the view it opens holds updates itself. */
const TAP_HOLD_MS = 3000;

/**
 * Notifications in the phone app: what a tapped one opens, this phone's number
 * for the server, and Apple's question the first time. Mounted by the paper host, once,
 * for one user. Nothing on the web, on Android and in apps before 1.3.0.
 */
export function PhonePush() {
  const { i18n } = useTranslation();
  const status = usePaperStatus();
  const [push, setPush] = useState<Push | null>(null);
  const locale = bookLocale(i18n.language);
  const notifies = status?.notifies === true;

  useEffect(() => {
    if (!isNativeShell()) return;
    let here = true;
    load().then(
      (m) => here && m.hasPush() && setPush(m),
      () => {}, // offline: the next start
    );
    return () => void (here = false);
  }, []);

  useEffect(
    () =>
      push?.listenToPush({
        tap: (id) => {
          setTimeout(holdUpdates(), TAP_HOLD_MS);
          openPhoneScan(id);
        },
        arrived: checkScanRequests,
      }),
    [push],
  );

  // The first time the app is opened signed in, Apple's question comes by itself
  // (owner, 2026-12-27); from then on this only tells the server the number.
  // Once it worked, not again before the next start (or another language);
  // allowed in iOS's Settings meanwhile, or offline: when the app is back
  useEffect(() => {
    if (!push || !notifies) return;
    let settled = false;
    const register = () => {
      if (settled || document.visibilityState !== "visible") return;
      settled = true;
      // An update would reload the page from under Apple's question
      const release = holdUpdates();
      push
        .askOnce(locale)
        .then(
          (done) => (settled = done),
          (e: unknown) => {
            settled = false;
            console.error("[push]", e);
          },
        )
        .finally(release);
    };
    register();
    document.addEventListener("visibilitychange", register);
    return () => {
      settled = true;
      document.removeEventListener("visibilitychange", register);
    };
  }, [push, notifies, locale]);

  return null;
}
