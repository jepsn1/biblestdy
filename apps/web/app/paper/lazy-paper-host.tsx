import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { isNativeShell } from "~/lib/api-base";
import { lazyModule, useLazyModule, whenIdle } from "~/lib/lazy-module";
import { postNotice } from "~/lib/notices";
import { useSignedInUser } from "~/lib/signed-in";
import { closePaper, usePaperRequest, usePaperStatus } from "./open-paper";

const host = lazyModule(() => import("./paper-host"));

/**
 * The paper sheet's host at the app root, code-split: it outlives moving
 * between the reader and Notes. Only for a signed-in user, and only where
 * pages can be read; fetched when the page is idle, or at once when asked.
 */
export function LazyPaperHost() {
  const user = useSignedInUser();
  useEffect(() => whenIdle(() => void import("./held-pages").then((m) => m.dropOldHeldPages(), () => {})), []);
  return user ? <Host key={user} /> : null;
}

function Host() {
  const { t } = useTranslation();
  const request = usePaperRequest();
  const available = usePaperStatus()?.available === true;
  const [idle, setIdle] = useState(false);
  // Soon in the app: its files are on the device, and a computer may be waiting
  useEffect(() => (available ? whenIdle(() => setIdle(true), isNativeShell() ? 300 : undefined) : undefined), [available]);
  const { value: mod, error, retry } = useLazyModule(host, idle || !!request);

  // Asked for and the download failed: say so (a deploy may have renamed the
  // chunk). One that failed while idle is tried again when asked for
  const [asked, setAsked] = useState(request);
  if (asked !== request) {
    setAsked(request);
    if (request && error) retry();
  }
  useEffect(() => {
    if (!error || !request || asked !== request) return;
    postNotice("page", {
      kind: "error",
      message: t("common.loadFailed"),
      action: { label: t("note.reloadPage"), run: () => window.location.reload() },
    });
    closePaper();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per failure
  }, [error]);

  return mod ? <mod.PaperHost /> : null;
}
