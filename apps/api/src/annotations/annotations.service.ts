import { ConflictException, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, isNull, ne } from 'drizzle-orm';
import type {
  Annotation,
  AnnotationMark,
  NewAnnotation,
  Deleted,
} from '@biblestdy/shared';
import { db } from '../db';
import { annotation } from '../db/schema';
import {
  anchorHere,
  candidateChapters,
  idIsAbbr,
  type AbbrOf,
} from '../notes/chapter-scope';

const MARKS = new Set<AnnotationMark>([
  'contour',
  'underline',
  'circle',
  'bracket',
]);

/** Persistence for inline annotations. All queries are scoped to a single user. */
@Injectable()
export class AnnotationsService {
  constructor(private readonly abbrOf: AbbrOf = idIsAbbr) {}

  async listForChapter(
    userId: string,
    translationId: string,
    book: string,
    chapter: number,
  ): Promise<Annotation[]> {
    const rows = await db
      .select()
      .from(annotation)
      .where(
        and(
          eq(annotation.userId, userId),
          eq(annotation.translationId, translationId),
          eq(annotation.book, book),
          eq(annotation.chapter, chapter),
          isNull(annotation.deletedAt),
        ),
      );
    return rows.map(toAnnotation);
  }

  /** The margin notes (those with text) written in other translations that
   * land in this chapter, by the verse-number map (as notes do). They keep
   * their own translation, numbers and words. */
  async listElsewhere(
    userId: string,
    translationId: string,
    book: string,
    chapter: number,
  ): Promise<Annotation[]> {
    const abbr = (await this.abbrOf(translationId)) ?? '';
    const rows = await db
      .select()
      .from(annotation)
      .where(
        and(
          eq(annotation.userId, userId),
          ne(annotation.translationId, translationId),
          eq(annotation.book, book),
          inArray(annotation.chapter, candidateChapters(abbr, book, chapter)),
          isNotNull(annotation.text),
          isNull(annotation.deletedAt),
        ),
      );
    const abbrs = new Map<string, string>();
    for (const id of new Set(rows.map((r) => r.translationId)))
      abbrs.set(id, (await this.abbrOf(id)) ?? '');
    const scope = { translationId, abbr, book, chapter, abbrs };
    return rows
      .filter((r) => r.text && anchorHere(r, scope) !== null)
      .map(toAnnotation);
  }

  /** Every live annotation of the user's, most recently edited first. */
  async listAll(userId: string): Promise<Annotation[]> {
    const rows = await db
      .select()
      .from(annotation)
      .where(and(eq(annotation.userId, userId), isNull(annotation.deletedAt)))
      .orderBy(desc(annotation.updatedAt));
    return rows.map(toAnnotation);
  }

  /** With an `id` the app made: sent again (the answer was lost), the row it
   * made the first time, as it is now; nothing is written. An id that is
   * another user's, or a row deleted since: 409, the app takes a new one. */
  async create(userId: string, data: NewAnnotation): Promise<Annotation> {
    const [row] = await db
      .insert(annotation)
      .values({ userId, ...data })
      .onConflictDoNothing({ target: annotation.id })
      .returning();
    if (row) return toAnnotation(row);
    const [known] = await db
      .select()
      .from(annotation)
      .where(
        and(
          eq(annotation.id, data.id!),
          eq(annotation.userId, userId),
          isNull(annotation.deletedAt),
        ),
      );
    if (!known) throw new ConflictException('id is taken');
    return toAnnotation(known);
  }

  /** Updates text, quote and/or dragged position of a annotation the user owns; null if not found. */
  async update(
    userId: string,
    id: string,
    patch: {
      text?: string | null;
      quote?: string;
      offsetX?: number;
      offsetY?: number;
      width?: number;
      mark?: AnnotationMark | null;
    },
  ): Promise<Annotation | null> {
    // Storing the quote (backfill) isn't an edit: keep "recently edited" order
    const edited = Object.entries(patch).some(
      ([k, v]) => k !== 'quote' && v !== undefined,
    );
    const [row] = await db
      .update(annotation)
      .set(edited ? { ...patch, updatedAt: new Date() } : patch)
      .where(
        and(
          eq(annotation.id, id),
          eq(annotation.userId, userId),
          isNull(annotation.deletedAt),
        ),
      )
      .returning();
    return row ? toAnnotation(row) : null;
  }

  /** Soft-deletes (#64); true if a live row of the user's was deleted. */
  async remove(userId: string, id: string): Promise<boolean> {
    const deleted = await db
      .update(annotation)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(annotation.id, id),
          eq(annotation.userId, userId),
          isNull(annotation.deletedAt),
        ),
      )
      .returning({ id: annotation.id });
    return deleted.length > 0;
  }

  /** Recently deleted (#261): deleted, not yet purged, newest first. */
  async listDeleted(userId: string): Promise<Deleted<Annotation>[]> {
    const rows = await db
      .select()
      .from(annotation)
      .where(
        and(eq(annotation.userId, userId), isNotNull(annotation.deletedAt)),
      )
      .orderBy(desc(annotation.deletedAt));
    return rows.map((r) => ({
      ...toAnnotation(r),
      deletedAt: r.deletedAt!.toISOString(),
    }));
  }

  /** Undo a delete (#64) — until the purge took it; null if not found. */
  async restore(userId: string, id: string): Promise<Annotation | null> {
    const [row] = await db
      .update(annotation)
      .set({ deletedAt: null })
      .where(
        and(
          eq(annotation.id, id),
          eq(annotation.userId, userId),
          isNotNull(annotation.deletedAt),
        ),
      )
      .returning();
    return row ? toAnnotation(row) : null;
  }
}

function toAnnotation(row: typeof annotation.$inferSelect): Annotation {
  return {
    id: row.id,
    translationId: row.translationId,
    book: row.book,
    chapter: row.chapter,
    text: row.text,
    updatedAt: row.updatedAt.toISOString(),
    quote: row.quote,
    startVerse: row.startVerse,
    startWord: row.startWord,
    endVerse: row.endVerse,
    endWord: row.endWord,
    offsetX: row.offsetX,
    offsetY: row.offsetY,
    width: row.width,
    mark: MARKS.has(row.mark as AnnotationMark)
      ? (row.mark as AnnotationMark)
      : null,
  };
}
