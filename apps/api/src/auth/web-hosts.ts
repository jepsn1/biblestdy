import type { BetterAuthOptions } from 'better-auth';

/**
 * Better Auth's base URL when the web app answers on more than one domain.
 *
 * `mainUrl` (BETTER_AUTH_URL) is the main address; `extraHosts` (WEB_HOSTS,
 * comma-separated host names) are other domains showing the same app. With
 * extra hosts the base URL follows the request's host, so sign-in, the emailed
 * link and the session cookie all stay on the domain the visitor came from.
 * Only listed hosts count; anything else falls back to the main address.
 *
 * The protocol is fixed to the main address's: it decides the cookie's name
 * (`__Secure-` on https), and a changed name would sign everyone out.
 */
export function baseURLFor(
  mainUrl: string,
  extraHosts: string | undefined,
): NonNullable<BetterAuthOptions['baseURL']> {
  const extra = (extraHosts ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  if (extra.length === 0) return mainUrl;
  const { host, protocol } = new URL(mainUrl);
  return {
    allowedHosts: [host, ...extra],
    protocol: protocol === 'https:' ? 'https' : 'http',
    fallback: mainUrl,
  };
}
