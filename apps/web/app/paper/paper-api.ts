import type {
  NewPaperReading,
  PaperDetails,
  PaperReading,
  PaperRefusal,
  PaperRefusalReason,
} from "@biblestdy/shared";
import { ApiError, api, apiError, sessionExpired } from "~/lib/query";
import { apiFetch } from "~/lib/session-transport";
import { thumbOf } from "./prepare-image";

/** The paper API as the sheet and the note use it. */
export interface PaperApi {
  readings(): Promise<PaperReading[]>;
  reading(id: string): Promise<PaperReading>;
  /** Repeating is safe. */
  create(reading: NewPaperReading): Promise<void>;
  /** Repeating replaces the photo. */
  putPage(readingId: string, pageId: string, page: { jpeg: Blob; position: number }): Promise<void>;
  removePage(readingId: string, pageId: string): Promise<void>;
  start(readingId: string): Promise<void>;
  retryPage(readingId: string, pageId: string): Promise<void>;
  skipPage(readingId: string, pageId: string): Promise<void>;
  /** The reading's text is in the saved note. */
  applied(readingId: string): Promise<void>;
  /** Cancels it, photos included; fine when it's gone already. */
  discard(readingId: string): Promise<void>;
  photo(pageId: string): Promise<Blob>;
  /** The page's small copy. */
  thumb(pageId: string): Promise<Blob>;
}

/** Why something didn't work, as the sheet says it. */
export type PaperProblem =
  | PaperRefusalReason
  | "offline"
  | "service"
  /** What it was about is no longer there. */
  | "gone"
  /** The browser can't open the picture. */
  | "undecodable"
  /** More photos than a reading takes. */
  | "full";

export function problemOf(e: unknown): PaperProblem {
  if (!(e instanceof ApiError)) return e instanceof TypeError ? "offline" : "service";
  const reason = (e.body as Partial<PaperRefusal> | null)?.reason;
  if (reason) return reason;
  if (e.status === 404) return "gone";
  if (e.status === 413) return "too_big"; // the proxy's own refusal has no reason
  return "service";
}

/** A call whose answer may be empty. */
async function send(method: string, path: string, body?: BodyInit): Promise<Response> {
  const res = await apiFetch(`/api/paper${path}`, {
    method,
    body,
    ...(typeof body === "string" && { headers: { "Content-Type": "application/json" } }),
  });
  if (res.ok) return res;
  if (res.status === 401) sessionExpired();
  throw await apiError(res, `${method} /api/paper${path}`);
}

/** Which sample the fake reader answers with (tests and demonstrations). */
function fixture(): string | null {
  try {
    return localStorage.getItem("paper.fixture");
  } catch {
    return null;
  }
}

const done = async (call: Promise<Response>) => void (await call);

export const paperApi: PaperApi = {
  readings: () => api<PaperReading[]>("/api/paper/readings"),
  reading: (id) => api<PaperReading>(`/api/paper/readings/${id}`),
  create: (reading) => done(send("POST", "/readings", JSON.stringify(reading))),
  putPage: async (readingId, pageId, { jpeg, position }) => {
    const thumb = await thumbOf(jpeg);
    const form = new FormData();
    // The fields before the file: the server knows them when it arrives
    form.append("position", String(position));
    const sample = fixture();
    if (sample) form.append("fixture", sample);
    if (thumb) form.append("thumb", thumb, "thumb.jpg");
    form.append("photo", jpeg, "page.jpg");
    return done(send("PUT", `/readings/${readingId}/pages/${pageId}`, form));
  },
  removePage: (readingId, pageId) => done(send("DELETE", `/readings/${readingId}/pages/${pageId}`)),
  start: (id) => done(send("POST", `/readings/${id}/start`)),
  retryPage: (readingId, pageId) => done(send("POST", `/readings/${readingId}/pages/${pageId}/retry`)),
  skipPage: (readingId, pageId) => done(send("POST", `/readings/${readingId}/pages/${pageId}/skip`)),
  applied: (id) => done(send("POST", `/readings/${id}/applied`)),
  discard: async (id) => {
    try {
      await send("DELETE", `/readings/${id}`);
    } catch (e) {
      if (problemOf(e) !== "gone") throw e;
    }
  },
  photo: async (pageId) => (await send("GET", `/photos/${pageId}`)).blob(),
  thumb: async (pageId) => (await send("GET", `/photos/${pageId}/thumb`)).blob(),
};

export const giveConsent = (version: number) => done(send("PUT", "/consent", JSON.stringify({ version })));

export const noteDetails = (noteId: string) => api<PaperDetails>(`/api/paper/notes/${noteId}`);

export const finishCheck = (noteId: string, checkId: string) =>
  done(send("PATCH", `/notes/${noteId}/checks/${checkId}`, JSON.stringify({ done: true })));

export const removePhoto = (pageId: string) => done(send("DELETE", `/photos/${pageId}`));
