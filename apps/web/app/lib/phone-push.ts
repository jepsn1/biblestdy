import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { BookLocale } from "@biblestdy/shared";
import { api } from "./query";

/**
 * Notifications in the iPhone app, on its own plugin (apps/mobile/ios/App/App/
 * PhonePush.swift, from 1.3.0). Loaded only in the shell. The native
 * fingerprint doesn't cover that plugin, so this code also reaches apps built
 * without it, and Android: ask `hasPush()` before anything else here.
 */
type Told = { request?: unknown };
interface PhonePushPlugin {
  checkPermissions(): Promise<{ receive: "prompt" | "granted" | "denied" }>;
  /** Shows Apple's question, once in the app's life. */
  requestPermissions(): Promise<{ receive: "granted" | "denied" }>;
  /** Apple's number for the app on this phone. */
  register(): Promise<{ token: string }>;
  addListener(event: "tap" | "arrived", listener: (told: Told) => void): Promise<PluginListenerHandle>;
}

const NAME = "PhonePush";
const plugin = registerPlugin<PhonePushPlugin>(NAME);

export function hasPush(): boolean {
  return Capacitor.isPluginAvailable(NAME);
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** `tap`: a notification was tapped, also one that started the app (it waits
 * for this listener). `arrived`: one came while the app was open. */
export function listenToPush(on: { tap: (requestId: string) => void; arrived: () => void }): () => void {
  if (!hasPush()) return () => {};
  const handles = [
    plugin.addListener("tap", ({ request }) => {
      if (typeof request === "string" && UUID.test(request)) on.tap(request);
    }),
    plugin.addListener("arrived", () => on.arrived()),
  ];
  return () => handles.forEach((h) => void h.then((handle) => handle.remove(), () => {}));
}

/** Tells the server this phone's number, once notifications are allowed; at
 * each start, since Apple may give a new one. False = not allowed. */
export async function registerPhone(locale: BookLocale): Promise<boolean> {
  if (!hasPush() || (await plugin.checkPermissions()).receive !== "granted") return false;
  const { token } = await plugin.register();
  await api("/api/push/device", { method: "PUT", body: JSON.stringify({ token, locale }) });
  return true;
}

const NOT_NOW = "push.notNow";
const NOT_NOW_MS = 30 * 24 * 60 * 60_000;

/** Whether to ask about notifications: iOS hasn't, and nobody said "Not now"
 * here in the last 30 days. */
export async function mayAskForPush(now = Date.now()): Promise<boolean> {
  if (!hasPush()) return false;
  try {
    if (now - Number(localStorage.getItem(NOT_NOW) ?? 0) < NOT_NOW_MS) return false;
  } catch {
    // storage blocked: ask
  }
  return (await plugin.checkPermissions()).receive === "prompt";
}

export function declinePush(now = Date.now()): void {
  try {
    localStorage.setItem(NOT_NOW, String(now));
  } catch {
    // asked again next time
  }
}

/** How it stands on this phone, for Settings. `old`: the installed app was built
 * without it. Null: not an iPhone app. */
export type PushState = "old" | "prompt" | "granted" | "denied";
export async function pushState(): Promise<PushState | null> {
  if (Capacitor.getPlatform() !== "ios") return null;
  return hasPush() ? (await plugin.checkPermissions()).receive : "old";
}

/** "Turn on": Apple's question, and after a yes this phone's number. */
export async function turnOnPush(locale: BookLocale): Promise<void> {
  if (!hasPush()) return;
  if ((await plugin.requestPermissions()).receive === "granted") await registerPhone(locale);
}
