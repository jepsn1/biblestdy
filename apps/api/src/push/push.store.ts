import type { BookLocale } from '@biblestdy/shared';
import { and, eq, exists, gt, lte, ne } from 'drizzle-orm';
import { db } from '../db';
import { session } from '../db/auth-schema';
import { pushDevice } from '../db/schema';

export interface PushDevice {
  sessionId: string;
  userId: string;
  token: string;
  locale: BookLocale;
}

/** The phones that may be notified, one per sign-in. */
export interface PushStore {
  /** A known token moves here: the phone has a new sign-in. */
  save(device: PushDevice): Promise<void>;
  remove(sessionId: string): Promise<void>;
  /** The user's phones whose sign-in is still good, without `sessionId`'s. */
  others(userId: string, sessionId: string, now: Date): Promise<PushDevice[]>;
  /** Apple no longer knows it. */
  dropToken(token: string): Promise<void>;
  /** Those whose sign-in has expired. */
  purge(now: Date): Promise<void>;
  deleteAllFor(userId: string): Promise<void>;
}

export class DrizzlePushStore implements PushStore {
  async save(device: PushDevice): Promise<void> {
    const { sessionId, userId, token, locale } = device;
    await db.transaction(async (tx) => {
      await tx
        .delete(pushDevice)
        .where(
          and(eq(pushDevice.token, token), ne(pushDevice.sessionId, sessionId)),
        );
      const set = { userId, token, locale, updatedAt: new Date() };
      await tx
        .insert(pushDevice)
        .values({ sessionId, ...set })
        .onConflictDoUpdate({ target: pushDevice.sessionId, set });
    });
  }

  async remove(sessionId: string): Promise<void> {
    await db.delete(pushDevice).where(eq(pushDevice.sessionId, sessionId));
  }

  others(userId: string, sessionId: string, now: Date): Promise<PushDevice[]> {
    return db
      .select({
        sessionId: pushDevice.sessionId,
        userId: pushDevice.userId,
        token: pushDevice.token,
        locale: pushDevice.locale,
      })
      .from(pushDevice)
      .innerJoin(session, eq(session.id, pushDevice.sessionId))
      .where(
        and(
          eq(pushDevice.userId, userId),
          ne(pushDevice.sessionId, sessionId),
          gt(session.expiresAt, now),
        ),
      );
  }

  async dropToken(token: string): Promise<void> {
    await db.delete(pushDevice).where(eq(pushDevice.token, token));
  }

  async purge(now: Date): Promise<void> {
    await db.delete(pushDevice).where(
      exists(
        db
          .select()
          .from(session)
          .where(
            and(
              eq(session.id, pushDevice.sessionId),
              lte(session.expiresAt, now),
            ),
          ),
      ),
    );
  }

  async deleteAllFor(userId: string): Promise<void> {
    await db.delete(pushDevice).where(eq(pushDevice.userId, userId));
  }
}
