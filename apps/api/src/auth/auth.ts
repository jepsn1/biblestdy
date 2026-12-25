import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db, schema } from '../db';
import { queueAuthEmail } from './email';
import { authOptions } from './options';
import { signInConfigFrom } from './sign-in-config';
import { baseURLFor } from './web-hosts';

const WEB_URL = process.env.BETTER_AUTH_URL ?? 'http://localhost:5173';

/** Which ways in this server has keys for. */
export const signInConfig = signInConfigFrom(process.env, WEB_URL);

/**
 * Better Auth instance: the set-up is in options.ts, the rules in
 * docs/login.md.
 *
 * Emails go through Resend (email.ts), link + code coalesced into one email.
 * Without RESEND_API_KEY (dev): link + code are logged to the api console.
 */
export const auth = betterAuth({
  ...authOptions({
    webUrl: WEB_URL,
    config: signInConfig,
    send: queueAuthEmail,
  }),
  // Follows the visitor's domain when WEB_HOSTS lists more (web-hosts.ts)
  baseURL: baseURLFor(WEB_URL, process.env.WEB_HOSTS),
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: 'pg', schema }),
});
