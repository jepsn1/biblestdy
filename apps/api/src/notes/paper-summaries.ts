import type { NotePaperSummary } from '@biblestdy/shared';

/**
 * What the notes API needs to know about paper: each note's photos and open
 * checks, for `Note.paper`. The paper module implements it: it provides
 * PAPER_SUMMARIES, exports it, and is @Global(), so the notes and connections
 * modules find it without importing it. An API without that module has no
 * photos (NO_PAPER).
 */
export interface PaperSummaries {
  /** By note id. Notes without photos or checks may be left out. */
  forNotes(noteIds: string[]): Promise<ReadonlyMap<string, NotePaperSummary>>;
}

export const PAPER_SUMMARIES = Symbol('PAPER_SUMMARIES');

export const NO_PAPER: PaperSummaries = {
  forNotes: () => Promise.resolve(new Map()),
};
