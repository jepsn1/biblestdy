import type { PaperReading, PaperResult } from "@biblestdy/shared";
import type { PaperBridge } from "./contracts";
import { holdsPage } from "./insert-text";

/**
 * A page from the phone on its way into the open note, under someone who may
 * be writing in it, may have the note open in two windows, or may close it any
 * moment. The order is what keeps it from going in twice or being lost
 * (docs/phone-scan-spec.md 7). What it touches is handed in, for the tests.
 */
export interface Landing {
  /** The note on screen as it is now; null: it was closed. */
  open(): { bridge: PaperBridge | null; undecided: boolean } | null;
  /** Not cancelled meanwhile. */
  wanted(): boolean;
  typing: { idle(): number; composing(): boolean };
  /** One tab at a time; resolves to what lets the next one in. */
  lock(): Promise<() => void>;
  claim: { others(): boolean; take(): void; drop(): void };
  /** As the server has it now; null: gone. Rejects without an answer. */
  reading(): Promise<PaperReading | null>;
  /** Into the text, at once; false: it couldn't be. */
  insert(bridge: PaperBridge, result: PaperResult): boolean;
  wait(ms: number): Promise<void>;
  /** The person pressed "Insert": now, whatever another tab claims. */
  pressed?: boolean;
}

export type Landed =
  /** In the text, or there already. Others wait until `free`; `settled` once
   * the server knows. */
  | { at: "in" | "there"; reading: PaperReading; free: () => void; settled: () => void }
  /** Another tab may have it: the person decides. */
  | { at: "offer" }
  | { at: "failed" }
  /** Handled elsewhere, or cancelled. */
  | { at: "over" }
  /** No answer, or not ready after all. */
  | { at: "later" }
  | { at: "closed" };

const PAUSE_MS = 1000;
const LONGEST_MS = 5000;
const BEAT_MS = 100;

/** Until they stop typing for a moment; someone who doesn't is not kept from
 * their page. Never in the middle of a composed letter. */
async function pause(l: Landing) {
  for (let waited = 0; l.open(); waited += BEAT_MS) {
    if (!l.typing.composing() && (l.typing.idle() >= PAUSE_MS || waited >= LONGEST_MS)) return;
    await l.wait(BEAT_MS);
  }
}

export async function landPage(l: Landing): Promise<Landed> {
  for (;;) {
    if (!l.pressed) await pause(l);
    const now = l.open();
    if (!now) return { at: "closed" };
    if (!l.wanted()) return { at: "over" };
    if (!now.bridge || now.undecided) {
      await l.wait(BEAT_MS);
      continue;
    }
    const free = await l.lock();
    const landed = await inLock(l, now.bridge, free);
    if (landed?.at !== "in" && landed?.at !== "there") free();
    if (landed) return landed;
  }
}

/** null: what is on screen changed meanwhile; from the start again. */
async function inLock(l: Landing, bridge: PaperBridge, free: () => void): Promise<Landed | null> {
  let reading: PaperReading | null;
  try {
    reading = await l.reading();
  } catch {
    return { at: "later" };
  }
  if (!reading || reading.status === "done") return { at: "over" };
  if (reading.status !== "ready" || !reading.result) return { at: "later" };
  const now = l.open();
  if (!now) return { at: "closed" };
  if (!l.wanted()) return { at: "over" };
  if (now.bridge !== bridge || now.undecided || l.typing.composing()) return null;

  const settled = () => {
    l.claim.drop();
    free();
  };
  if (holdsPage(bridge.text(), reading.result)) return { at: "there", reading, free, settled };
  if (!l.pressed && l.claim.others()) return { at: "offer" };
  l.claim.take();
  if (!l.insert(bridge, reading.result)) {
    l.claim.drop();
    return { at: "failed" };
  }
  return { at: "in", reading, free, settled };
}

const OTHERS_WAIT_MS = 60_000;

/** How long a page a computer asked for is left to that computer before this
 * device offers it. (Clocks differ: never more than the whole of it.) */
export function leftToAsker(reading: Pick<PaperReading, "asked" | "updatedAt">, now = Date.now()): number {
  if (!reading.asked) return 0;
  return Math.max(0, Math.min(OTHERS_WAIT_MS, Date.parse(reading.updatedAt) + OTHERS_WAIT_MS - now));
}

/** One tab at a time, by name; where the browser has no locks, at once. */
export async function tabLock(name: string): Promise<() => void> {
  if (typeof navigator === "undefined" || !navigator.locks) return () => {};
  return new Promise((got) => {
    navigator.locks.request(name, () => new Promise<void>((free) => got(free))).catch(() => got(() => {}));
  });
}

/** When something was last typed, and whether a letter is being composed. */
export function watchTyping(): Landing["typing"] & { stop: () => void } {
  let last = 0;
  let composing = false;
  const typed = () => void (last = Date.now());
  const starts = () => void (composing = true);
  const ends = () => {
    composing = false;
    typed();
  };
  const on = [
    ["beforeinput", typed],
    ["input", typed],
    ["compositionstart", starts],
    ["compositionend", ends],
  ] as const;
  for (const [type, fn] of on) document.addEventListener(type, fn, true);
  return {
    idle: () => Date.now() - last,
    composing: () => composing,
    stop: () => {
      for (const [type, fn] of on) document.removeEventListener(type, fn, true);
    },
  };
}
