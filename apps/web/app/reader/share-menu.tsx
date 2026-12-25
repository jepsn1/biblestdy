import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "~/components/ui/popover";
import { apiBase } from "~/lib/api-base";
import { bookLocale } from "~/lib/book-name";
import { shareTarget, type ShareTarget } from "~/lib/share";
import { lazyModule, useLazyModule } from "~/lib/lazy-module";

/**
 * "Share with a friend" (#182) — a quiet link the reader chooses, never a
 * prompt (lib/support.ts). Where the device has a share sheet
 * (`navigator.share`: phones, some desktops) it opens that — Instagram,
 * Messages and the rest are there. Else a small popover: Copy link, Facebook
 * or Messenger, WhatsApp, Email (share-choices.tsx, fetched when pointed at).
 */
const choicesModule = lazyModule(() => import("./share-choices"));

/** What this page shares (lib/share.ts), and the device's share sheet. */
export function useShare() {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  // The app shell's origin is capacitor://localhost — share the site
  const origin = apiBase || (typeof window === "undefined" ? "" : window.location.origin);
  const target = shareTarget(pathname, origin, bookLocale(i18n.language), t);
  // After mount: no share sheet during a prerender
  const [native, setNative] = useState(false);
  useEffect(() => setNative(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);
  return { target, native };
}

/** Opens the share sheet. False: it couldn't (not just dismissed). */
export async function nativeShare(target: ShareTarget): Promise<boolean> {
  try {
    await navigator.share({ title: target.title, text: target.text, url: target.url });
    return true;
  } catch (e) {
    return e instanceof DOMException && e.name === "AbortError";
  }
}

async function copyLink(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}

/** "Copied", read out (and shown beside Copy link while it lasts). */
export function useCopy(url: string) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [said, setSaid] = useState("");
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    const ok = await copyLink(url);
    setCopied(ok);
    // Clear first: the same words twice are read again
    setSaid("");
    window.setTimeout(() => setSaid(ok ? t("share.copiedLive") : t("share.copyFailed")), 50);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 3000);
  };
  const live = (
    <span aria-live="polite" className="sr-only">
      {said}
    </span>
  );
  return { copied, copy, live };
}

/**
 * The share link's trigger, styled by the place it sits in (`className`).
 * Visible `children`; `name` is its full accessible name (contains them).
 */
export function ShareMenu({
  className,
  children,
  name,
  align = "center",
  side = "top",
}: {
  className?: string;
  children: React.ReactNode;
  name?: string;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
}) {
  const { t } = useTranslation();
  const { target, native } = useShare();
  const { copied, copy, live } = useCopy(target.url);
  const firstChoice = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const { value: ui } = useLazyModule(choicesModule, open);

  if (native) {
    return (
      <>
        <button
          type="button"
          aria-label={name}
          className={className}
          onClick={() =>
            void nativeShare(target).then((ok) => {
              // No sheet after all (blocked): the link goes on the clipboard
              if (!ok) void copy();
            })
          }
        >
          {children}
        </button>
        {live}
      </>
    );
  }
  return (
    <>
      <Popover open={open && !!ui} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<button type="button" aria-label={name} className={className} onPointerEnter={choicesModule.preload} onFocus={choicesModule.preload} />}
        >
          {children}
        </PopoverTrigger>
        <PopoverContent
          side={side}
          align={align}
          // Its own Esc: the Settings panel it may sit in stays open
          data-share-choices=""
          initialFocus={() => firstChoice.current}
          className="w-auto min-w-[208px] gap-0 rounded-field p-[6px]"
        >
          <PopoverTitle className="sr-only">{t("share.menuTitle")}</PopoverTitle>
          {ui && <ui.ShareChoices copy={copy} copied={copied} target={target} itemClassName="menu-row" firstRef={firstChoice} />}
        </PopoverContent>
      </Popover>
      {live}
    </>
  );
}
