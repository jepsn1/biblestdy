import type { NoteAbout, PaperReading, PaperStatus } from "@biblestdy/shared";
import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { isNativeShell } from "~/lib/api-base";
import { ApiError, api } from "~/lib/query";
import { useSignedInUser } from "~/lib/signed-in";

/**
 * Opening the paper sheet from anywhere, kept apart from the sheet (its own
 * chunk, at the app root: lazy-paper-host). Root reaches this module, which is
 * also evaluated at build (SPA prerender): `@biblestdy/shared` as types only.
 */
export type PaperRequest =
  | { target: "new"; place?: NoteAbout; files?: File[]; camera?: boolean }
  | { target: "insert"; noteId: string; files?: File[]; camera?: boolean };

let request: PaperRequest | null = null;
const listeners = new Set<() => void>();
function setRequest(next: PaperRequest | null) {
  request = next;
  listeners.forEach((l) => l());
}

export function openPaper(r: PaperRequest): void {
  setRequest(r);
}

const resumed = new WeakMap<PaperRequest, PaperReading>();

/** Opens the sheet on an unfinished reading: its photos wait, are being read,
 * or need a hand. (openPaper always starts a new one.) */
export function resumePaper(reading: PaperReading): void {
  const r: PaperRequest =
    reading.target === "insert" && reading.noteId
      ? { target: "insert", noteId: reading.noteId }
      : { target: "new", ...(reading.place && { place: reading.place }) };
  resumed.set(r, reading);
  setRequest(r);
}

/** The reading a request goes on with, if any. */
export function resumedReading(r: PaperRequest): PaperReading | undefined {
  return resumed.get(r);
}

/** The sheet closed: the host calls it. */
export function closePaper(): void {
  setRequest(null);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** What the sheet was last asked to do; null = closed. A new object for each
 * openPaper. */
export function usePaperRequest(): PaperRequest | null {
  return useSyncExternalStore(
    subscribe,
    () => request,
    () => null,
  );
}

type CapacitorPlugins = { isPluginAvailable?: (name: string) => boolean };

/** Photos can be taken or chosen here: the web, or an app built with the
 * camera plugin. Without it iOS ends the app when an image input offers the
 * camera, so every image input, drop and paste asks this first. */
export function canPhotograph(): boolean {
  if (!isNativeShell()) return true;
  const cap = (window as { Capacitor?: CapacitorPlugins }).Capacitor;
  return cap?.isPluginAvailable?.("Camera") === true;
}

/** Query keys, for invalidating (the user's id follows each). */
export const PAPER_STATUS_KEY = ["paper", "status"] as const;
export const PAPER_READINGS_KEY = ["paper", "readings"] as const;

const OFF: PaperStatus = { available: false, sample: false, consentVersion: 0, consented: false, pagesLeft: 0 };

const storeKey = (user: string) => `paper.status:${user}`;

function lastStatus(user: string): PaperStatus | undefined {
  try {
    const raw = localStorage.getItem(storeKey(user));
    return raw ? (JSON.parse(raw) as PaperStatus) : undefined;
  } catch {
    return undefined;
  }
}

async function fetchStatus(user: string): Promise<PaperStatus> {
  const status = await api<PaperStatus>("/api/paper/status").catch((e: unknown) => {
    // An API without paper
    if (e instanceof ApiError && e.status === 404) return OFF;
    throw e;
  });
  try {
    localStorage.setItem(storeKey(user), JSON.stringify(status));
  } catch {
    // storage full or blocked: the next visit starts unknown
  }
  return status;
}

/** Whether pages can be read here. Until the API answers, what it said last
 * time on this device; undefined = never heard (show a skeleton). No request
 * without a session. */
export function usePaperStatus(): PaperStatus | undefined {
  const user = useSignedInUser();
  const { data, isError } = useQuery({
    queryKey: [...PAPER_STATUS_KEY, user],
    queryFn: () => fetchStatus(user!),
    enabled: !!user,
    placeholderData: () => (user ? lastStatus(user) : undefined),
  });
  if (data || !user || !isError) return data;
  return lastStatus(user) ?? OFF;
}

/** Whether to show the ways in to paper; undefined = not known yet. */
export function usePaperOffered(): boolean | undefined {
  const status = usePaperStatus();
  if (!canPhotograph()) return false;
  return status?.available;
}

let readingSince: number | null = null;

/** Milliseconds until the readings are asked for again: 1.5s while a page is
 * being read, 4s once that has gone on for 20s, else false. */
export function pollDelay(readings: readonly Pick<PaperReading, "status">[], now = Date.now()): number | false {
  if (!readings.some((r) => r.status === "reading")) {
    readingSince = null;
    return false;
  }
  readingSince ??= now;
  return now - readingSince < 20_000 ? 1500 : 4000;
}

const NONE: PaperReading[] = [];

/** The user's unfinished readings; asked again while one is being read and
 * the page is visible. A finished new note's reading leaves the list. */
export function useOpenReadings(): PaperReading[] {
  const user = useSignedInUser();
  const available = usePaperStatus()?.available === true;
  const { data = NONE } = useQuery({
    queryKey: [...PAPER_READINGS_KEY, user],
    queryFn: () => api<PaperReading[]>("/api/paper/readings"),
    enabled: !!user && available,
    refetchInterval: (query) => pollDelay(query.state.data ?? NONE),
  });
  return data;
}
