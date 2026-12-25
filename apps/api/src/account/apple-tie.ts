import { symmetricDecrypt } from 'better-auth/crypto';
import { Logger } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { revokeAppleToken } from '../auth/apple';
import { auth, signInConfig } from '../auth/auth';
import { db } from '../db';
import { account } from '../db/auth-schema';

const logger = new Logger('Account');

/** Cuts the user's tie with Apple, as Apple asks of an app that deletes
 * accounts. Never throws; does nothing without Apple's keys. */
export async function cutAppleTie(userId: string): Promise<void> {
  const { apple } = signInConfig;
  if (!apple) return;
  try {
    const rows = await db
      .select({ token: account.refreshToken })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, 'apple')));
    const { secretConfig: key } = await auth.$context;
    for (const { token } of rows)
      if (token)
        await revokeAppleToken(
          apple,
          await symmetricDecrypt({ key, data: token }),
        );
  } catch (e) {
    logger.error(`Apple tie not cut: ${(e as Error).message}`);
  }
}
