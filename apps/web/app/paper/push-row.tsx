import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "~/components/ui/button";
import { isNativeShell } from "~/lib/api-base";
import { bookLocale } from "~/lib/book-name";
import type { PushState } from "~/lib/phone-push";
import { usePaperStatus } from "./open-paper";
import { pushAnswered } from "./phone-push";

/** Settings, the iPhone app only: whether notifications are on, and the way to
 * turn them on. Always there, also when the app is too old for them. */
export function PushRow() {
  const { t, i18n } = useTranslation();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const notifies = usePaperStatus()?.notifies === true;
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Again when the app comes back: from the iPhone's own Settings, say
  useEffect(() => {
    if (!isNativeShell()) return;
    let here = true;
    const look = () => {
      if (document.visibilityState !== "visible") return;
      import("~/lib/phone-push")
        .then((m) => m.pushState())
        .then(
          (s) => here && setState(s),
          (e: unknown) => console.error("[push]", e),
        );
    };
    look();
    document.addEventListener("visibilitychange", look);
    return () => {
      here = false;
      document.removeEventListener("visibilitychange", look);
    };
  }, []);

  async function turnOn() {
    setBusy(true);
    setFailed(false);
    const push = await import("~/lib/phone-push");
    try {
      await push.turnOnPush(bookLocale(i18n.language));
      pushAnswered();
    } catch (e) {
      console.error("[push]", e);
      setFailed(true);
    }
    const now = await push.pushState().catch(() => null);
    if (now) setState(now);
    setBusy(false);
    // The button is gone: the focus waits here
    if (now !== "prompt") box.current?.focus({ preventScroll: true });
  }

  if (!notifies || !state) return null;
  // Allowed, but Apple or our server didn't answer: the button stays
  const button = state === "prompt" || failed;
  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      <div className="panel-row flex-wrap gap-y-2">
        <span className="flex min-w-0 flex-1 basis-[11rem] flex-col">
          <span id={`${id}-label`}>{t("phonePush.setting.label")}</span>
          <span id={`${id}-hint`}>{t(`phonePush.setting.${button ? "hint" : state}` as "phonePush.setting.hint")}</span>
        </span>
        {button && (
          <Button variant="soft" size="compact" aria-describedby={`${id}-label ${id}-hint`} aria-disabled={busy} onClick={() => !busy && void turnOn()}>
            {t("phonePush.on")}
          </Button>
        )}
      </div>
      {failed && (
        <p role="alert" className="px-[12px] pb-2 text-control text-destructive">
          {t("phonePush.setting.failed")}
        </p>
      )}
    </div>
  );
}
