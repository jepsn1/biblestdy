# Signing in

Ways in: a code (or link) by e-mail, e-mail + password, Google, Apple, passkeys (Face ID, fingerprint). One verified address = one account, whichever way it is opened.

- Server: `apps/api/src/auth/` (Better Auth). Web: `routes/signin.tsx`, `lib/sign-in.ts`, `lib/passkey.ts`, `reader/sign-in-methods.tsx`.
- Shell bridge: `apps/web/app/lib/native-auth.ts` (the interface), `native-auth-impl.ts` (the plugins; owned by the app's branch).

## 1. The rules

1. **A password is only ever stored together with proof of the address.** "Create a password" and "Forgot password" are the same thing: the page sends a code to the address, then `POST /api/auth/sign-in/email-otp` with `{ email, otp, newPassword }`. No password row exists before the code is right, so nobody can prepare an account at someone else's address. Better Auth's own `/sign-up/email` and its reset routes are switched off.
2. **No user row is ever created with an unverified address** (`databaseHooks.user.create`). A Google or Apple account whose address isn't verified is refused.
3. Setting a new password over an old one signs out every other device.
4. Adding a way in (Google, Apple, passkey) needs a session younger than a day. Older: the page asks for an e-mailed code first.
5. The e-mailed code always works, so it is the way in nobody can remove. Exception: an address from Apple's "Hide My Email" depends on Apple, so Apple can't be disconnected from such an account.
6. No message says whether an address has an account.
7. Tries are limited per IP (`rate-limit.ts`) and per address (`attempts.ts`), the latter because an attacker can have thousands of IPs. After 20 password tries in an hour the password rests until the hour is over; a code still works, and opens it again. After 5 wrong codes in a day the codes sent to that address have ten digits instead of six. So a stranger's guessing locks nobody out.

## 2. What the server offers: `GET /api/sign-in-options`

Public, no session.

```json
{
  "google": { "web": true, "webClientId": "….apps.googleusercontent.com", "iosClientId": "….apps.googleusercontent.com" },
  "apple": { "web": true },
  "passkey": { "rpId": "wellwornbible.com" }
}
```

`google` / `apple` is `null` while its keys are missing: no button anywhere. `web: false` = the redirect can't run, but the app's native sign-in can. In the app, Google shows only when that system's id is there: `iosClientId` on iOS, `webClientId` on Android. `rpId` = the domain passkeys belong to. The website shows passkeys only on that domain (not on biblestdy.com); the app shows them when the bridge has `passkey`.

## 3. The phone app

### What the app's branch implements

`createNativeAuth()` in `apps/web/app/lib/native-auth-impl.ts`, returning a `NativeAuth`. Leave out each method the running app has no plugin for. When the person closes the system's sheet, throw `NativeAuthCancelled`. Any other error may be thrown as it is; the page says "try again".

The web code does all calls to the server. The plugin only talks to iOS/Android.

### Google

1. The page makes a random `nonce` and calls `google({ webClientId, iosClientId, nonce })`.
2. The plugin asks for an ID token. iOS: client id = `iosClientId`. Android: server client id = `webClientId`. Any of the three client ids is accepted as the token's audience.
3. It returns `{ idToken, nonceUsed }`. `nonceUsed: false` if the plugin can't pass a nonce on.
4. The page sends `POST /api/auth/sign-in/social` `{ provider: "google", idToken: { token, nonce? } }` (from Settings: `/api/auth/link-social`, same body).

### Apple (iOS)

1. The page calls `apple({ nonce })`. Ask for the scopes `email` and `name`.
2. Return `{ idToken, authorizationCode, givenName, familyName, nonceUsed }`. The audience is the bundle id `com.biblestdy.app`.
3. The page sends `POST /api/auth/sign-in/social` `{ provider: "apple", idToken: { token, nonce?, user: { name: { firstName, lastName } } }, additionalData: { authorizationCode } }`. The server swaps the code for a refresh token (kept encrypted), which it needs to revoke the tie when the account is deleted.

Apple sends the name only the first time. It is kept when the account is made; later sign-ins without a name don't erase it.

### Passkeys

The app can't use the web view's own WebAuthn (its origin is `capacitor://localhost`), so the plugin does it with the system's API for the domain `wellwornbible.com`.

1. The page fetches the options (`GET /api/auth/passkey/generate-register-options` or `…/generate-authenticate-options`) and gives the JSON to `passkey.create(options)` / `passkey.get(options)` untouched.
2. The plugin returns WebAuthn's response as JSON (`RegistrationResponseJSON` / `AuthenticationResponseJSON`, base64url strings, untouched).
3. The page sends it to `/api/auth/passkey/verify-registration` / `…/verify-authentication`.

**The challenge without cookies:** on the web, the server remembers the challenge by a cookie. The app has none, so the server also gives shell origins the header `set-auth-challenge` with the options, and the page sends its value back as `x-auth-challenge` when verifying. Handled in `lib/passkey.ts` and `auth/shell-bearer.ts`; the plugin sees nothing of it.

What the system needs:

- iOS: the entitlement *Associated Domains* with `webcredentials:wellwornbible.com`, and `https://wellwornbible.com/.well-known/apple-app-site-association` naming `<TEAM_ID>.com.biblestdy.app`.
- Android: `https://wellwornbible.com/.well-known/assetlinks.json` with the package name and the signing certificate's SHA-256. Android signs with the origin `android:apk-key-hash:<base64url of that SHA-256>`; the server accepts it once `ANDROID_CERT_SHA256` is set (it works the hash out itself).

The API answers both files (`/api/app-links/apple`, `/api/app-links/android`) from env. They reach their addresses through Caddy, once, in the block for wellwornbible.com:

```
handle /.well-known/apple-app-site-association {
	rewrite * /api/app-links/apple
	reverse_proxy biblestdy-api:3001
}
handle /.well-known/assetlinks.json {
	rewrite * /api/app-links/android
	reverse_proxy biblestdy-api:3001
}
```

### The session

A sign-in lasts 90 days from the last visit (owner, 2026-12-27; `STAY_SIGNED_IN_S`), on every device. Signing out ends it at once.

As today: a successful sign-in answers with `set-auth-token` to shell origins; the page keeps it in the Keychain/Keystore and sends it as `Authorization: Bearer`. The same for every new route.

## 4. Keys (env)

Production: root `.env`. Development: `apps/api/.env`. A restart of the API picks them up; no new build. All optional.

| Name | What |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | the *Web application* client |
| `GOOGLE_IOS_CLIENT_ID` | the *iOS* client |
| `GOOGLE_ANDROID_CLIENT_ID` | the *Android* client |
| `APPLE_CLIENT_ID` | the Services ID (website), `com.biblestdy.app.web` |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | the key that signs. The private key is the `.p8` file's text on one line with `\n` for each line break. The client secret is made from it when needed and never stored |
| `APPLE_BUNDLE_ID` | default `com.biblestdy.app` |
| `PASSKEY_RP_ID` | default `localhost` when `BETTER_AUTH_URL` is localhost, else `wellwornbible.com`. **Never change it once people have passkeys: they all stop working** |
| `ANDROID_CERT_SHA256` | the signing certificate's SHA-256 (`AA:BB:…`), several with commas |

## 5. What the owner has to create

### Google (console.cloud.google.com)

1. Make a project, "Well-Worn Bible".
2. *Google Auth Platform → Branding*: name Well-Worn Bible, support e-mail, home page `https://wellwornbible.com`, privacy policy `https://wellwornbible.com/privacy`, authorised domains `wellwornbible.com` and `biblestdy.com`.
3. *Audience*: External. Press **Publish app** (in "Testing" only listed testers get in). Scopes: only `openid`, `email`, `profile`; those need no review by Google.
4. *Clients → Create client → Web application*. Authorised redirect URIs, exactly:
   - `https://wellwornbible.com/api/auth/callback/google`
   - `https://biblestdy.com/api/auth/callback/google`
   - `http://localhost:5173/api/auth/callback/google` (development)

   Gives `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
5. *Create client → iOS*: bundle id `com.biblestdy.app`. Gives `GOOGLE_IOS_CLIENT_ID`.
6. *Create client → Android*: package `com.biblestdy.app` and the signing certificate's SHA-1. Gives `GOOGLE_ANDROID_CLIENT_ID`.

### Apple (developer.apple.com → Certificates, Identifiers & Profiles)

1. *Identifiers → App IDs → com.biblestdy.app*: tick **Sign in with Apple** (primary App ID) and **Associated Domains**. Save. The app's profile has to be made again afterwards.
2. *Identifiers → + → Services IDs*: description "Well-Worn Bible", identifier `com.biblestdy.app.web`. Open it, tick **Sign in with Apple → Configure**. Primary App ID: `com.biblestdy.app`.
   - Domains: `wellwornbible.com`, `biblestdy.com`
   - Return URLs: `https://wellwornbible.com/api/auth/callback/apple`, `https://biblestdy.com/api/auth/callback/apple`

   The identifier is `APPLE_CLIENT_ID`.
3. *Keys → +*: name "Well-Worn Bible sign-in", tick **Sign in with Apple**, configure with the primary App ID. Download the `.p8` file (possible **once**; keep it safe). Gives `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY`. The Team ID stands top right on the page: `APPLE_TEAM_ID`.
4. *Services → Sign in with Apple for Email Communication → Configure*: add the domain `biblestdy.com` and the address `auth@biblestdy.com`. Without this, people who hide their address from us never get our e-mails.

Then: put the values in the root `.env`, add the two Caddy blocks from section 3, restart the API.

Apple doesn't allow `localhost`, so its website sign-in can only be tried on the real domains.

## 6. The demo account (Apple's reviewer)

An ordinary account with e-mail and password, filled with example notes, highlights and margin notes. Nothing in the app knows about it. The script makes it, or puts it back as it was; it refuses an address that belongs to a real account. Choose an address you own, so a code can reach you.

```sh
docker exec -e DEMO_EMAIL=… -e DEMO_PASSWORD=… biblestdy-api node apps/api/tools/demo-account.mjs
```

Run it again before each review: the reviewer may have tried "Delete account". `--delete` removes it. In App Store Connect write the address and the password under *App Review Information → Sign-in required*, and: "Tap **Password** on the sign-in screen."

## 7. Trying it without keys

Codes stand in the API's log when `RESEND_API_KEY` is empty. `auth/sign-in.spec.ts` runs the real set-up with Google's and Apple's servers stood in for. Passkeys work on `localhost`, also with Chrome's virtual authenticator.
