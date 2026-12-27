import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { isNativeShell } from "~/lib/api-base";
import { bookLocale } from "~/lib/book-name";
import i18n from "~/lib/i18n";
import { dismissNotice, peekNotice, postNotice } from "~/lib/notices";
import { holdUpdates } from "~/lib/ota-hold";
import { cn } from "~/lib/utils";
import "../locales/phone-push";
import { usePaperStatus } from "./open-paper";
import { checkScanRequests, openPhoneScan } from "./waiting-scan";

type Push = typeof import("~/lib/phone-push");
const load = (): Promise<Push> => import("~/lib/phone-push");

/** Whether the question stands: said once here, shown in two places. */
let asking = false;
const listeners = new Set<() => void>();
function setAsking(next: boolean) {
  if (asking === next) return;
  asking = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const useAsking = () => useSyncExternalStore(subscribe, () => asking, () => false);

/** Answered in Settings: not asked again here. */
export const pushAnswered = () => setAsking(false);

function answer(yes: boolean) {
  setAsking(false);
  void load()
    .then((push) => (yes ? push.turnOnPush(bookLocale(i18n.language)) : push.declinePush()))
    .catch((e: unknown) => console.error("[push]", e));
}

/** An app update may start as the app comes forward: a tap goes before it,
 * until the view it opens holds updates itself. */
const TAP_HOLD_MS = 3000;

/**
 * Notifications in the phone app: what a tapped one opens, this phone's number
 * for the server, and the question at start. Mounted by the paper host, once,
 * for one user. Nothing on the web, on Android and in apps before 1.3.0.
 */
export function PhonePush() {
  const { t, i18n } = useTranslation();
  const status = usePaperStatus();
  const [push, setPush] = useState<Push | null>(null);
  const locale = bookLocale(i18n.language);
  const notifies = status?.notifies === true;
  const may = notifies && status.consented;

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

  // Once it worked, not again before the next start (or another language);
  // allowed in iOS's Settings meanwhile, or offline: when the app is back
  useEffect(() => {
    if (!push || !notifies) return;
    let settled = false;
    const register = () => {
      if (settled || document.visibilityState !== "visible") return;
      settled = true;
      push.registerPhone(locale).then(
        (done) => (settled = done),
        (e: unknown) => {
          settled = false;
          console.error("[push]", e);
        },
      );
    };
    register();
    document.addEventListener("visibilitychange", register);
    return () => {
      settled = true;
      document.removeEventListener("visibilitychange", register);
    };
  }, [push, notifies, locale]);

  useEffect(() => {
    if (!push || !may) return;
    let here = true;
    push.mayAskForPush().then((yes) => here && setAsking(yes), () => {});
    return () => {
      here = false;
      setAsking(false);
    };
  }, [push, may]);

  // Never in the way of another message; answered elsewhere, it goes
  const ask = useAsking();
  useEffect(() => {
    if (!ask || peekNotice("page")) return;
    const id = postNotice("page", {
      kind: "info",
      message: t("phonePush.ask"),
      action: { label: t("phonePush.on"), run: () => answer(true) },
      onClose: () => answer(false), // its × is "Not now"
    });
    return () => dismissNotice(id);
  }, [ask, t]);

  return null;
}

/** The same question where a computer's request is seen: on the view it opens,
 * and under "Sent to your computer" (the line at start gives way to "Your
 * computer is waiting", and was never seen by who needed it); nothing once it is
 * answered or needn't be asked. `onAnswered`: put the focus somewhere. */
export function TurnOnPush({ className, card = false, onAnswered }: { className?: string; /** On a surface of its own. */ card?: boolean; onAnswered?: () => void }) {
  const { t } = useTranslation();
  if (!useAsking()) return null;
  const say = (yes: boolean) => {
    answer(yes);
    onAnswered?.();
  };
  return (
    <div className={cn("flex flex-col gap-[12px]", card ? "surface-card rounded-card p-[16px]" : "items-center text-center", className)}>
      <p className={cn("max-w-[36rem] text-phone text-balance", !card && "text-muted-foreground")}>{t("phonePush.ask")}</p>
      <div className={cn("flex flex-wrap gap-[12px]", !card && "justify-center")}>
        <Button type="button" variant="soft" size="touch" onClick={() => say(true)}>
          {t("phonePush.on")}
        </Button>
        <Button type="button" variant="ghost" size="touch" onClick={() => say(false)}>
          {t("phonePush.notNow")}
        </Button>
      </div>
    </div>
  );
}
