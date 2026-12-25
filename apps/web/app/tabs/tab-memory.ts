import type { Tab } from "./tabs";

/**
 * What each tab remembers: its address, and per address the spot on it (the
 * verse, the place in the list, the words searched for). For this session, and
 * in localStorage across a restart. One user's: another account starts empty.
 * The row keeps the addresses itself (tab-bar.tsx); pages keep their spots
 * through `useTabSpot`.
 */
export interface Spots {
  /** The verse at the top, the word it starts at, and px from the top edge. */
  read: { verse: number; word?: number; top?: number };
  notes: { top: number; words?: string };
  settings: { top: number };
  search: { words: string; top: number };
}

interface Kept {
  href?: string;
  /** Newest last. */
  spots: [address: string, spot: unknown][];
}
type Store = { user: string | null } & Partial<Record<Tab, Kept>>;

/** Pages a tab keeps a spot on (a list, and the lists behind it). */
export const MAX_SPOTS = 12;
export const MEMORY_KEY = "tabMemory";

/** The address a spot belongs to. In Read the chapter: its `?p` comes and goes.
 * Elsewhere the query too: it says which list. */
export function spotAddress(tab: Tab, at: { pathname: string; search: string }): string {
  return tab === "read" ? at.pathname : at.pathname + at.search;
}

/** An address worth coming back to: without what pointed at one verse or note. */
export function keptHref(tab: Tab, at: { pathname: string; search: string }): string {
  if (tab !== "read") return at.pathname + at.search;
  const p = new URLSearchParams(at.search).get("p");
  return p ? `${at.pathname}?p=${p}` : at.pathname;
}

/** The address asks for a verse or a note: that wins over what is remembered. */
export function asksForPlace(search: string): boolean {
  const params = new URLSearchParams(search);
  return ["v", "note", "mark"].some((k) => params.has(k));
}

export function tabMemory(storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null, user: () => string | null) {
  let store: Store | null = null;
  let dirty = false;

  function mine(): Store {
    if (!store) {
      try {
        store = JSON.parse(storage?.getItem(MEMORY_KEY) ?? "null") as Store | null;
      } catch {
        store = null;
      }
      if (typeof store !== "object") store = null;
    }
    if (!store || store.user !== user()) store = { user: user() };
    return store;
  }
  const kept = (tab: Tab): Kept => {
    const k = mine()[tab];
    return k && Array.isArray(k.spots) ? k : (mine()[tab] = { spots: [] });
  };

  return {
    /** The tab's last address, null before any. */
    href: (tab: Tab): string | null => kept(tab).href ?? null,
    visit(tab: Tab, href: string) {
      if (kept(tab).href === href) return;
      kept(tab).href = href;
      dirty = true;
    },
    remember<T extends Tab>(tab: T, address: string, spot: Spots[T]) {
      const k = kept(tab);
      k.spots = [...k.spots.filter(([a]) => a !== address), [address, spot] as [string, unknown]].slice(-MAX_SPOTS);
      dirty = true;
    },
    recall<T extends Tab>(tab: T, address: string): Spots[T] | null {
      return (kept(tab).spots.find(([a]) => a === address)?.[1] as Spots[T] | undefined) ?? null;
    },
    /** Signed out: the next person here finds nothing of it. */
    clear() {
      store = null;
      dirty = false;
      try {
        storage?.removeItem(MEMORY_KEY);
      } catch {
        // Blocked: then nothing was written either
      }
    },
    /** Writes what changed; the caller decides how often. */
    save() {
      if (!dirty || !store) return;
      dirty = false;
      try {
        storage?.setItem(MEMORY_KEY, JSON.stringify(store));
      } catch {
        // Full or blocked: it lasts the session
      }
    },
  };
}
