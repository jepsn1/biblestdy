import { useSyncExternalStore } from "react";
import { isNativeShell } from "~/lib/api-base";

/** Chromium's install prompt event (not in lib.dom — spec'd but non-standard). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type PwaInstall =
  | { kind: "unavailable" }
  | { kind: "prompt"; install: () => Promise<boolean> }
  | { kind: "ios-instructions" };

function isInstalled(): boolean {
  return (
    // The app from the store: its web view is no Safari
    isNativeShell() ||
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari's pre-standard flag
    (navigator as { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
  return ios && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

const UNAVAILABLE: PwaInstall = { kind: "unavailable" };
const IOS: PwaInstall = { kind: "ios-instructions" };

let offer: PwaInstall = UNAVAILABLE;
const listeners = new Set<() => void>();
function setOffer(next: PwaInstall) {
  offer = next;
  listeners.forEach((l) => l());
}

// Chromium says it once, soon after the app loads: heard from the start (root
// imports this), whichever page asks for it later
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep the mini-infobar quiet; we own the moment
    const ev = e as BeforeInstallPromptEvent;
    const mine: PwaInstall = {
      kind: "prompt",
      install: async () => {
        await ev.prompt();
        const { outcome } = await ev.userChoice;
        // An event asks once; after a no Chromium sends a new one when it likes
        if (offer === mine) setOffer(UNAVAILABLE);
        return outcome === "accepted";
      },
    };
    setOffer(mine);
  });
  window.addEventListener("appinstalled", () => setOffer(UNAVAILABLE));
}

function read(): PwaInstall {
  if (isInstalled()) return UNAVAILABLE;
  return isIosSafari() ? IOS : offer;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

/**
 * How this browser can install the PWA: Chromium exposes a deferred
 * beforeinstallprompt we can re-fire from a button; iOS Safari has NO install
 * API — the only path is the user's own Share → Add to Home Screen, so we
 * offer instructions. Installed (standalone) → unavailable.
 */
export function usePwaInstall(): PwaInstall {
  return useSyncExternalStore(subscribe, read, () => UNAVAILABLE);
}
