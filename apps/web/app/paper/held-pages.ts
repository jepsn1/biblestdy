import type { NewPaperReading } from "@biblestdy/shared";

/**
 * Photos kept on this device until the server has them (IndexedDB): Android
 * may end the app, and the network may be gone. Kept per user, and gone once
 * sent, on sign-out, when the account is deleted, and after HELD_DAYS.
 */
export interface HeldPage {
  /** The page's id. */
  id: string;
  userId: string;
  /** What the server needs to know before it takes the page. */
  reading: NewPaperReading;
  position: number;
  width: number;
  height: number;
  jpeg: ArrayBuffer;
  /** When it was put here. */
  at: number;
}

export const HELD_DAYS = 7;
const HELD_MS = HELD_DAYS * 24 * 60 * 60 * 1000;

/** Where they are kept. */
export interface HeldStore {
  put(page: HeldPage): Promise<void>;
  remove(ids: string[]): Promise<void>;
  all(): Promise<HeldPage[]>;
  clear(): Promise<void>;
}

export interface HeldPages {
  hold(page: Omit<HeldPage, "at">): Promise<void>;
  /** The server has it, or it was removed. */
  release(...ids: string[]): Promise<void>;
  releaseReading(readingId: string): Promise<void>;
  /** The user's own, in page order. Drops everyone's that are too old. */
  of(userId: string): Promise<HeldPage[]>;
}

export function heldPages(store: HeldStore, now: () => number = Date.now): HeldPages {
  return {
    hold: (page) => store.put({ ...page, at: now() }),
    release: (...ids) => store.remove(ids),
    async releaseReading(readingId) {
      const all = await store.all();
      await store.remove(all.filter((p) => p.reading.id === readingId).map((p) => p.id));
    },
    async of(userId) {
      const all = await store.all();
      const old = all.filter((p) => now() - p.at > HELD_MS);
      if (old.length) await store.remove(old.map((p) => p.id));
      return all.filter((p) => p.userId === userId && !old.includes(p)).sort((a, b) => a.position - b.position);
    },
  };
}

/** For tests. */
export function memoryStore(): HeldStore {
  const pages = new Map<string, HeldPage>();
  return {
    put: async (p) => void pages.set(p.id, p),
    remove: async (ids) => ids.forEach((id) => pages.delete(id)),
    all: async () => [...pages.values()],
    clear: async () => pages.clear(),
  };
}

const DB = "biblestdy-paper";
const PAGES = "pages";

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(PAGES, { keyPath: "id" });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error("IndexedDB"));
  });
}

/** One transaction; the connection closes with it, so nothing blocks. */
async function run<T>(mode: IDBTransactionMode, work: (pages: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(PAGES, mode);
      const request = work(tx.objectStore(PAGES));
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = tx.onabort = () => reject(tx.error ?? new Error("IndexedDB"));
    });
  } finally {
    db.close();
  }
}

const deviceStore: HeldStore = {
  put: async (page) => void (await run("readwrite", (s) => void s.put(page))),
  remove: async (ids) => void (await run("readwrite", (s) => ids.forEach((id) => void s.delete(id)))),
  all: async () => (await run<HeldPage[]>("readonly", (s) => s.getAll() as IDBRequest<HeldPage[]>)) ?? [],
  clear: async () => void (await run("readwrite", (s) => void s.clear())),
};

/** This device's. Storage may be blocked or full: callers carry on without. */
export const deviceHeldPages = heldPages(deviceStore);

/** Sign-out and account deletion: the next person here finds none, whoever's
 * they were. Never rejects. */
export async function clearHeldPages(): Promise<void> {
  try {
    await deviceStore.clear();
  } catch (e) {
    console.error("[paper] held pages", e);
  }
}
