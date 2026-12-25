import { createHmac, randomInt } from 'node:crypto';
import type { AuthContext } from 'better-auth';

/**
 * Tries per e-mail address, whichever IP they come from: the limits per IP
 * (rate-limit.ts) don't stop someone who has thousands of them.
 *
 * Nobody is locked out by a stranger's guessing:
 * - password: after `max` tries the password rests until the hour is over;
 *   a code by e-mail works all the while, and a right one opens it again.
 * - code: never refused. Codes sent from then on are longer, past guessing.
 *
 * Tries at the very same moment can slip a few past `max`.
 * Addresses without an account are counted too, so nothing is given away.
 * Kept in Better Auth's `rate_limit` table, the address only as a keyed hash.
 */
const HOUR = 60 * 60;
export const ADDRESS_LIMITS = {
  password: { window: HOUR, max: 20 },
  code: { window: 24 * HOUR, max: 5 },
} as const;

type Kind = keyof typeof ADDRESS_LIMITS;
type Ctx = Pick<AuthContext, 'adapter' | 'secret'>;
interface Bucket {
  count: number;
  /** When the window began: rejected and later tries don't extend it. */
  lastRequest: number;
}

const model = 'rateLimit';
const byKey = ({ secret }: Ctx, kind: Kind, email: string) => {
  const hash = createHmac('sha256', secret)
    .update(email.toLowerCase())
    .digest('base64url');
  return [{ field: 'key', value: `address|${kind}|${hash}` }];
};
const openedBefore = (kind: Kind) =>
  Date.now() - ADDRESS_LIMITS[kind].window * 1000;

/** Counts a try. False = too many in this window. */
export async function countTry(
  ctx: Ctx,
  kind: Kind,
  email: string,
): Promise<boolean> {
  const where = byKey(ctx, kind, email);
  const fresh = { count: 1, lastRequest: Date.now() };
  const row = await ctx.adapter.findOne<Bucket>({ model, where });
  if (!row) {
    try {
      await ctx.adapter.create({
        model,
        data: { key: where[0].value, ...fresh },
      });
      return true;
    } catch (e) {
      // Another try made the row just now, or the database is down
      if (!(await ctx.adapter.findOne({ model, where }))) throw e;
    }
  } else if (Number(row.lastRequest) <= openedBefore(kind)) {
    const over = {
      field: 'lastRequest',
      operator: 'lte' as const,
      value: Number(row.lastRequest),
    };
    if (
      await ctx.adapter.incrementOne({
        model,
        where: [...where, over],
        increment: {},
        set: fresh,
      })
    )
      return true;
  }
  const { max } = ADDRESS_LIMITS[kind];
  const room = { field: 'count', operator: 'lt' as const, value: max };
  return !!(await ctx.adapter.incrementOne({
    model,
    where: [...where, room],
    increment: { count: 1 },
  }));
}

/** Whether this address has had its share of tries. Counts nothing. */
export async function triesUsedUp(
  ctx: Ctx,
  kind: Kind,
  email: string,
): Promise<boolean> {
  const row = await ctx.adapter.findOne<Bucket>({
    model,
    where: byKey(ctx, kind, email),
  });
  return (
    !!row &&
    row.count >= ADDRESS_LIMITS[kind].max &&
    Number(row.lastRequest) > openedBefore(kind)
  );
}

/** The owner got in: start over. */
export async function forgetTries(
  ctx: Ctx,
  kind: Kind,
  email: string,
): Promise<void> {
  await ctx.adapter.deleteMany({ model, where: byKey(ctx, kind, email) });
}

/** Six digits; ten while someone is guessing at the address. */
export function makeCode(underAttack: boolean): string {
  const digits = underAttack ? 10 : 6;
  return Array.from({ length: digits }, () => randomInt(10)).join('');
}
