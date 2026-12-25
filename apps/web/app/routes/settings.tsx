import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { APP_NAME } from "~/lib/app-info";
import { loadHighlightLabels } from "~/lib/highlight-labels";
import i18n from "~/lib/i18n";
import { loadReaderStyle } from "~/lib/reader-style";
import { sessionIfAny } from "~/lib/require-auth";
import { loadSingleKeys } from "~/lib/shortcuts";
import { loadTextSize } from "~/lib/text-size";
import { zoomLockHandle } from "~/lib/viewport";
import { ColorNamesDialog } from "../reader/color-names-dialog";
import { DeleteAccountDialog, SettingsContent, SignOutDialog } from "../reader/settings-panel";
import { useTabAgain } from "../tabs/bar-state";
import { TabPage } from "../tabs/tab-page";
import { useTabSpot } from "../tabs/use-tab-spot";
import type { Route } from "./+types/settings";

// App route: zoom locked (#61) — the in-app Text size setting enlarges text
export const handle = zoomLockHandle;

export function meta() {
  return [{ title: `${i18n.t("tabs.settings")} — ${APP_NAME}` }];
}

export async function clientLoader() {
  // Signed out too: how the app looks is set on the device
  const session = await sessionIfAny({ cached: true });
  if (!session) return { email: null };
  const id = session.user.id;
  await Promise.all([loadReaderStyle(id), loadTextSize(id), loadHighlightLabels(id), loadSingleKeys(id)]);
  return { email: session.user.email };
}

/**
 * The Settings tab (docs/phone-tabs-spec.md): the cards of the reader's
 * settings panel, as one long page. The panel stays the way in on wide screens.
 */
export default function SettingsRoute({ loaderData }: Route.ComponentProps) {
  const { t } = useTranslation();
  const viewport = useRef<HTMLDivElement>(null);
  const { back, save } = useTabSpot("settings");
  useLayoutEffect(() => {
    if (back) viewport.current?.scrollTo({ top: back.top });
  }, [back]);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const keep = () => save({ top: el.scrollTop });
    el.addEventListener("scroll", keep, { passive: true });
    return () => el.removeEventListener("scroll", keep);
  }, [save]);
  useTabAgain("settings", () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.current?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  });

  const [open, setOpen] = useState<"signOut" | "delete" | "colors" | null>(null);
  // The row that asked: the focus comes back to it
  const asked = useRef<HTMLElement | null>(null);
  const ask = (dialog: NonNullable<typeof open>) => (e: React.MouseEvent<HTMLElement>) => {
    asked.current = e.currentTarget;
    setOpen(dialog);
  };
  const dialog = (name: typeof open) => ({ open: open === name, onOpenChange: (next: boolean) => setOpen(next ? name : null) });

  return (
    <TabPage title={t("tabs.settings")} viewportRef={viewport}>
      <SettingsContent page email={loaderData.email} onSignOut={ask("signOut")} onDelete={ask("delete")} onColorNames={ask("colors")} />
      <SignOutDialog {...dialog("signOut")} returnFocus={() => asked.current} />
      <DeleteAccountDialog {...dialog("delete")} returnFocus={() => asked.current} />
      <ColorNamesDialog {...dialog("colors")} returnTo={asked} />
    </TabPage>
  );
}
