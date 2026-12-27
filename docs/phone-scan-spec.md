# Spec: scan with the phone, write on the computer

Written from the code in worktree `scan-words`. Nothing was run. Web paths are under `apps/web/app`, API paths under `apps/api/src`. *Request* = "the computer asks a phone for pages for this note".

## 1. The experience

1. On a computer, **Scan paper note** never opens a file picker. It asks your phone.
2. No dialog (except the one-time consent). The caret stays put; you keep writing.
3. One quiet row floats over the note: "Check your phone". No line of text moves.
4. The phone gets a notification. Tapping it opens one small view, not the note.
5. "Scan" opens the camera. Then "Send", or "Next page" (up to 6).
6. The phone says "Sent to your computer". You can put it away.
7. The computer says "Reading your page…".
8. The text goes in after the paragraph you were in **when you clicked**: "The page is added · Undo".
9. No notification? Opening the app shows the request. This needs no new app build.
10. From Notes, a blank note opens first, then the same happens. Dropping and pasting images stay as they are.

The feature is **done** only when the notification works on his iPhone (slice 6). Before that, report it as "works, notification still to come".

## 2. Desktop

**Which devices:** `!hasHandCamera()` (`paper/camera.ts`) and no files. Phones and tablets keep the camera in the tap.

**Placement:** a raised pill at the bottom of `note-frame` in `reader/note-panel-body.tsx`, outside the scroll, so it shows wherever you are in a long note. While it shows, the scroll area gets matching space at its end and `scroll-padding-bottom`, so the caret line is never covered. `NotePaper` keeps the logic and draws the pill through a portal into that slot. `PendingPage` is hidden while the pill stands for the same reading. Phone icon, `soft` buttons, no spinner, one per note.

| State | EN | DA | Buttons |
|---|---|---|---|
| Asked, `notified > 0` | Check your phone | Se på din telefon | Cancel / Annullér |
| Asked, `notified = 0` | Open Well-Worn Bible on your phone | Åbn Well-Worn Bible på din telefon | Cancel |
| Either, after 15 s unopened | Nothing there? Open Well-Worn Bible on your phone and sign in. | Kom der ikke noget? Åbn Well-Worn Bible på din telefon, og log ind. | Cancel |
| Phone view open, or pages arriving | Scanning on your phone… | Du scanner med telefonen… | Cancel |
| Reading | Reading your page… (exists) | Læser din side… | Cancel |
| In | The page is added (exists) | Siden er tilføjet | Undo · Close |
| Page failed | the existing `trouble` text for its cause | same | see below |
| Couldn't ask | No connection. Try again. | Ingen forbindelse. Prøv igen. | Try again |

**A blank note** (from Notes, the palette, the new-note choice): the row is a card in the middle of the page instead, "Scan with your phone", with what to do. A small row at the foot of an empty note read as "it just opened writing" (owner, 2026-12-27). From the first letter typed it is the row again.

**Page failed:**
- `unreadable`, `too_long`, `not_notes`: "Scan again" / "Scan igen" (asks the phone again).
- `refused`: no "Scan again"; its text already says to write it yourself.
- `service`: "Try again" (`retryPage`).
- Beside pages that were read: "Continue without page 2" (exists). The only page: Cancel.

**Rules**
- Each change is spoken once with `announce()`. The pill never takes focus and is not a live region.
- **Second click, same note:** the same request, asked again. **Another note:** the newest wins, unless the phone is already scanning for the first; then both stay.
- **Unused after 30 minutes:** the pill leaves silently.
- **Consent missing:** the existing sheet asks on the computer. After "Yes" it closes and asks the phone; it must not call `choosePhotos()` there.
- **Every other door** (band, drawing, list, palette, new-note choice): `create({about: place})`, open the note where that door opens notes today, then ask.
- **"Hard to read → Scan it again":** the same. The old note's id is kept in `paper.asked`. `takesPlaceOf(newNoteId, oldNoteId)` runs only once the insertion is saved, and `useReplaced` then re-reads it. Cancel drops it. So nobody is offered to delete the good note before its replacement exists.
- **Blank note:** keep its `freshNotes` mark. `dropUntouched()` skips a note while its request is live. When the request ends and the note is closed, run `dropUntouched()`. Known leftover: closing the tab mid-wait can leave one empty note.
- **Dropped images keep their sheet.** On a computer its "Scan again" opens files, so it reads "Choose images" there (string exists).

## 3. Phone

One full-screen view, `paper/phone-scan.tsx`. No tab bar, note, title or text.

**A. Start**
> **Scan paper note** / **Scan papirnote**
> It goes into the note on your computer. Up to 6 pages. / Den kommer ind i noten på din computer. Op til 6 sider.
> [ **Scan** ] · ✕ Close / Luk

"Scan" calls `choosePhotos()` in the tap. A notification tap probably doesn't count as one (untested), so this tap is needed.

**B. Pages.** Large picture, small ones under it, existing Turn · Scan again · Remove.
> [ **Send** / "Send 2 pages" / "Send 2 sider" ] · [ Next page / Næste side ]

At six, "Next page" goes away.

**C. Sending:** "Sending…" / "Sender…"

**D. Sent**, only after `/start` succeeded; focus on the heading, one `lightTap()`:
> **Sent to your computer** / **Sendt til din computer** · [ Done / Færdig ]

Done is optional: leaving the app clears D. While D is open it follows the reading. If a page fails, D becomes F, while the paper is still in hand. No "ready" notice, no "Open".

**E. Over:** "Your computer is no longer waiting." / "Din computer venter ikke længere." [ Close / Luk ]. If the request ended while the camera was open, E shows afterwards.

**F. Retake** (reading at `attention`): the `trouble` text for the cause, then [ **Scan again** ]; Send follows. `too_long` keeps the existing two-halves path. `refused` offers only Close.

✕ never cancels the computer's request. With unsent pages it asks: "Send the page?" / "Send siden?" → Send · Delete / Slet. Delete removes the pages; the computer goes back to "Check your phone".

**Finding the request**
- Notification tap: the view opens, however old the request. Ended: E.
- App started or brought forward within 2 minutes of `askedAt`: view A opens by itself.
- Otherwise one line via `postNotice("page")`: "Your computer is waiting for a page" / "Din computer venter på en side", action **Scan**, which opens the camera directly. It never covers reading.
- Closed with ✕: that `id` + `askedAt` isn't shown again until the computer asks again, a notification is tapped, or the app restarts.

**Checking:** `GET /api/paper/requests` at start and on becoming visible, then every 10 s for 2 minutes. After that, at most once a minute, on a touch. Push being on changes nothing here, since a notification can be lost. Any signed-in phone with `hasHandCamera()` and `canScan()` asks; its cached `consented` is ignored, because the server checks. An open view repeats `PUT …/phone` every 10 s, which also tells it when the request ends.

`holdUpdates()` is held while the view is open, however it opened.

## 4. First use, and phones without notifications

**App 1.2.0 and phone browsers, signed in:** everything works except the notification. The new web code reaches the app over the air.

**Not signed in on the phone:** sign in once; the request is then found. No QR code (section 10).

**Turning notifications on** (app 1.3.0). Conditions: plugin present, iOS permission undecided, `notifies` true, consented to scanning, no "Not now" in the last 30 days. Never tied to "first scan". Shown at app start as a page notice, and in D:
> Get a notification when your computer needs a page? / Få en notifikation, når din computer mangler en side?
> [ Turn on / Slå til ] · Not now / Ikke nu

Only "Turn on" triggers Apple's one-time question. Denied in iOS: never asked again.

## 5. Failures

| What | Computer | Phone |
|---|---|---|
| Notification lost, Focus, denied | Text changes at 15 s | Opening the app shows A or the line |
| Daily limit, paper off, three unfinished | Existing problem text, before the phone is asked | – |
| Cancelled, expired, note deleted | Pill goes | E |
| ✕, nothing sent | "Check your phone" | Closes |
| App killed while the view was open | "Check your phone" after 30 s | – |
| Network lost while sending | "Scanning…", then "Check your phone" | "No connection. Your pages are still here." · Try again (exists) |
| Phone dies after uploads | On expiry: existing "Pages waiting to be read · See" | Reopening shows B while live |
| Another reading under way (`busy`) | – | "Other pages are being read. Try again in a moment." / "Andre sider bliver læst. Prøv igen om lidt." · Try again |
| Computer reloaded or on another note | Text goes in when that note opens in this tab | – |
| Tab closed | Text is offered (Insert / Discard, exists) | – |
| Two phones | Pages join, at most 6 | Once sent, the other shows E |

## 6. Data and endpoints

A request is its own row. The reading is made at the **first page**, with the request's id, so unused clicks don't fill the three-unfinished limit (`paper/limits.ts`).

`migrations/2026-12-29-paper-request.sql`, mirrored in `db/schema.ts`:

```sql
CREATE TABLE IF NOT EXISTS paper_request (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  session_id text NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  note_id uuid NOT NULL REFERENCES note(id) ON DELETE CASCADE,
  translation_id text NOT NULL,
  locale text NOT NULL CHECK (locale IN ('da','en')),
  phone_until timestamptz,
  notified integer NOT NULL DEFAULT 0,
  asked_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS paper_request_user_idx ON paper_request (user_id, asked_at);
ALTER TABLE paper_reading ADD COLUMN IF NOT EXISTS asked boolean NOT NULL DEFAULT false;
```

`session_id` = the asking computer; signing out there ends the request.

`packages/shared/src/paper.ts`:

```ts
export const SCAN_REQUEST_MS = 30 * 60_000
export interface NewScanRequest { id: string; noteId: string; translationId: string; locale: BookLocale }
export interface ScanRequest extends NewScanRequest {
  askedAt: string; expiresAt: string
  phoneOpen: boolean            // now < phone_until
  notified: number              // devices Apple accepted it for
  reading: PaperReading | null
}
// PaperReading += asked: boolean · NewPaperReading += asked?: true · PaperStatus += notifies: boolean
```

**Live** = `now < expires_at`, the note is live, and there is no reading yet or it is `collecting`/`attention`.

All behind `SessionGuard`, matched by **user id**:

| Endpoint | Does |
|---|---|
| `POST /api/paper/requests` | Checks consent, reader, live note, `pagesLeft`, the three-unfinished limit (not counting its own reading). Deletes the user's other requests that have no reading and no open phone. Same id = ask again: new `askedAt`, expiry and session. Commits, then notifies. Another user's id: 404. Reading under way: 409 `busy` |
| `GET /api/paper/requests` | Live ones, newest first; the phone takes the first |
| `GET /api/paper/requests/:id` | For the computer, every 2 s while its tab is visible. Answers for any existing request, live or not |
| `PUT /api/paper/requests/:id/phone` `{state}` | `open`: `phone_until` = +30 s. `camera`: +5 min, because timers may stop behind the camera (untested). `closed`: null. Returns the request; not live: 404 |
| `DELETE /api/paper/requests/:id` | Cancel; discards its unfinished reading and aborts the worker |

**Changes in `PaperService`** (inside the existing `forUser` lock)
- `create` with `asked: true`: the request must exist, else 404. Its note, translation and locale win over the body. `place` is filled from the note's About, so "v. 16" keeps its context. An expired row is still accepted, so an offline phone can finish.
- `putPage` on an asked reading moves `expires_at` to 30 minutes from now.
- `applied` deletes the request. **`discard` of a reading does not**; the computer's own discard uses `DELETE /requests/:id`.
- `purgePaper`: requests expired for over a day. `deleteAllFor`: requests too.
- `NewReadingDto` gets optional `asked`. The phone sends an explicit `{id, target: "insert", noteId, translationId, locale, asked: true}`.

**Accepted loss:** with target `insert`, a heading that only names a book doesn't set the note's book, and "Which book is this page about?" isn't asked. "Put under a book…" remains. To keep a linked heading, `insertion()` (`paper/insert-text.ts`) must not drop a repeated heading that holds a link.

## 7. How the text lands while you type

**At the click** (`paper/asked.ts`, new; `sessionStorage` key `paper.asked`): `{id, noteId, askedAt, replaces?, place: {hash, index} | null}`. A hash of the paragraph, never its text. Cleared on sign-out and account deletion. The bridge gets `mark()`, which keeps the caret block's Lexical key and updates hash and index as that block changes or moves.

**Finding the place:**
1. the marked key, if that block is still in this editor;
2. after a reload or remount, the block with that hash; if several, the one nearest the index;
3. otherwise the end of the note.

Never the current caret.

**Before every automatic insertion, in this order**
1. Wait for 1 s without typing, at most 5 s. During IME composition, keep waiting.
2. Take the cross-tab lock `paper:<id>` (`navigator.locks`; without it, go on). A `localStorage` claim from another tab means: offer, don't insert.
3. Fetch the reading. Not `ready`, gone, or no answer: don't insert.
4. Re-read bridge, note id and `undecided` from refs. If the editor changed or the user is undecided, start again at 1.
5. `holdsPage` on the **current** text: if true, only tell the server.
6. Set `started` and the claim, and insert synchronously. Keep the lock until saved and `applied`; then remove the claim.

A duplicated tab, or a page already handled on the phone, therefore can't put it in twice.

**Inserting:** `insert(markdown, title, {at, quiet: true})` in `reader/paper-text.ts`.
- Marked block empty: blocks go **before** it, and the line stays if the caret is in it. Today it is removed and the selection cleared, which would stop the typing.
- No scroll to centre. Measure the caret block (or the first visible one) before and after, and correct the scroll by the difference.
- One history step, so Ctrl+Z works.

**Undo:** stays 20 s or until Close; for asked pages it doesn't go at the first keystroke. If other text changed meanwhile, it removes the inserted blocks while they are unedited; otherwise the button goes.

**Who else sees it**
- `insertExpected(id)` is also true for ids in `paper.asked`. The entry goes at insertion, cancel or discard.
- While an entry exists, the readings list is refetched when the tab gets focus.
- Another device with that note open offers an `asked` page only once it has been ready for 60 s (`updatedAt`).
- `PaperHost`: no "ready" or "help" notice for an `asked` reading, except in the asking tab when its note is **not** on screen.

**Polling:** `useScanRequest()` asks every 2 s only while this tab has a live request. When the reading leaves `collecting`, put it in the readings list; `pollDelay` takes over.

## 8. Native push

Swift goes in the **app target**, not a package and not `capacitor.config.ts`. The native fingerprint doesn't hash those files, so 1.2.0 keeps getting updates. Not compiled or tried on a device.

**iOS files** (`apps/mobile/ios/App/`)
- `App/PhonePush.swift` (new): `AppViewController: CAPBridgeViewController`, registering `PhonePushPlugin` in `capacitorDidLoad()`. The plugin is Capacitor's `pushNotificationHandler`. Methods `checkPermissions`, `requestPermissions`, `register` (resolves with the token). Events: `tap {request}`, and `arrived` in the foreground, where banner and sound also show.
- `App/SceneDelegate.swift`: create `AppViewController()`. Pass `connectionOptions.notificationResponse` to the plugin, which sends `tap` with `retainUntilConsumed`. Needed because a request older than 2 minutes doesn't open by itself. No other cold-start code; a repeated `tap` for the open view does nothing.
- `App/AppDelegate.swift`: forward the two remote-registration callbacks to Capacitor's notifications.
- `App/Base.lproj/Main.storyboard`: the same class. `App.xcodeproj/project.pbxproj`: add the file.
- `App/App.entitlements`: `aps-environment` = `development`; the App Store export should make it `production`.
- `InfoPlist.strings`, en: "Scan your paper notes to turn them into a note." da: "Scan dine papirnoter, så de bliver til en note." Until 1.3.0, iOS's camera question still says "Take a photo".
- `.github/workflows/ios.yml`: require `aps-environment` in the project, and read its exact value, `production`, in the signed app. Version 1.3.0.

**Web:** `lib/phone-push.ts`, loaded by the paper host. Guard with `Capacitor.isPluginAvailable("PhonePush")`. `tap`: open the view from a validated uuid. `arrived`: check requests at once. Register at each start **and after sign-in**, once allowed.

**Server:** module `push/`: `apns.sender.ts`, `push.service.ts`, `push.controller.ts`, stores. `migrations/2026-12-30-push-device.sql`:

```sql
CREATE TABLE IF NOT EXISTS push_device (
  session_id text PRIMARY KEY REFERENCES session(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  locale text NOT NULL CHECK (locale IN ('da','en')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_device_user_idx ON push_device (user_id);
```

- `PUT /api/push/device {token, locale}` upserts by session; a known token moves here. Token: hex only, at most 200 characters, since it goes into Apple's URL. `DELETE /api/push/device`. Sign-out cascades. Add an explicit step to `AccountService`. The purge deletes devices whose session has expired.
- Node `http2` to `api.push.apple.com`. ES256 token as in `auth/apple.ts`, cached 50 minutes. `alert`, priority 10, `apns-expiration` = `expires_at`, `apns-collapse-id` = request id. 3 s timeout.
- Send to the user's unexpired sessions except the asking one. Not twice within 5 s; at most 20 an hour per user (in memory).
- 410: delete the device. 403: log it. A failure is `notified: 0`, never an error.
- Text: **Scan paper note** / "Tap to scan it into the note on your computer." · **Scan papirnote** / "Tryk for at scanne den til noten på din computer." No note title: it would show on the lock screen.

**Privacy text** (`locales/trust.ts`, both languages, same slice): "Three things are passed on" becomes four: Apple gets a device number, this fixed text and a random request number. `storeBody`: we store the device number until you sign out or that sign-in expires.

**Session length:** Better Auth's default is 7 days, renewed by use, and nothing overrides it. Someone who leaves the phone app closed for a week gets no notification and must sign in again. Proposed: `session.expiresIn` = 90 days in `auth/options.ts`. It applies to **every** sign-in, shared computers too, so it needs the owner's yes.

**Env:** `APNS_KEY_ID`, `APNS_PRIVATE_KEY`; existing `APPLE_TEAM_ID`, `APPLE_BUNDLE_ID`. The key is one line with `\n`, read by the existing `pem()` (its log text must name the right key). Key or team id missing: one log line at start, `notifies: false`, `notified: 0`, permission never asked. Dev and tests stay this way.

**Owner, once** (steps 1–3 can be done now)
1. developer.apple.com → Identifiers → `com.biblestdy.app` → tick Push Notifications → Save.
2. Keys → + → Apple Push Notifications service, Production → download the `.p8` (possible only once). Not the sign-in key.
3. Put the key id and the one-line key in the server's root `.env`; redeploy.
4. Approve the signed iOS run for 1.3.0; install it from TestFlight.
5. Open the app, tap **Turn on**, allow. Then click Scan paper note on the computer.

## 9. Slices

1. **API, unseen.** Migration, `schema.ts`, shared types, paper service/store/controller/dto, `purge.ts`.
   *Tests:* ask twice = one row; newest wins, but not over an open phone; other user 404; cancelled then create 404; expired then create works; upload extends; discarding a reading keeps the request; sign-out ends it; unused requests don't count toward three; place comes from About.
2. **Phone view.** `phone-scan.tsx`, `use-waiting-scan.ts`, `locales/paper.ts`, `paper-host.tsx`. Reuses `paperSession`; after Delete, a new session with the same id.
   - The phone session's id joins the ids `sendHeldPages` skips, so an older copy can't land after a retake. On `gone`, release its held pages; `continueHeld` must not turn them into a new note.
   - `/read` has 0.5 KB of its 350 KB budget left: poller, notice, view and strings stay behind the lazy paper host. Run `bundle:check`.
   *Tests:* closing never cancels; "Sent" only after start; D turns into F; retake keeps good pages; opens by itself only within 2 minutes; shown once per `askedAt`; no "ready" notice.
   **Deploy.** Then the owner opens the app, waits a few seconds, closes and reopens it. Only after that slice 4, or his first try may meet the old app.
3. **Landing.** `paper-text.ts`, `paper-bridge.tsx`, `use-paper-bridge.ts`, `contracts.ts`, `insert-text.ts`, `use-insert.ts`, `arrivals.ts`.
   *Tests:* marked block edited, deleted, reloaded; blank line holding the caret; editor remounted during the wait; undo after typing elsewhere; two tabs insert once; already handled on the phone = nothing goes in.
4. **Computer.** `scan.ts`, `asked.ts`, `ask-phone.ts` (lazy), `use-scan-request.ts`, `note-paper.tsx`, `note-panel-body.tsx`, `open-note.ts`, `paper-sheet.tsx`, `page-tray.tsx`, `use-start-paper.ts`, `settings-panel.tsx`.
   *Tests:* the button never makes a file input; drop unchanged; blank note spared, then dropped; no "Delete the first" before the new page is in. Two-window flow in `tools/review/paper-flow.mjs` with the fake reader: type during arrival in a long note; check caret, scroll and text. Check Safari.
5. **Push server and web,** built alongside 4. `push/`, `phone-push.ts`, `trust.ts`, the "Turn on" line. Dark until key and build exist.
   *Tests:* asking session excluded; expired sessions skipped and purged; 410 deletes; timeout gives 0; bad token refused; no key.
6. **iOS 1.3.0,** built alongside 4. Section 8 files, `docs/MOBILE.md`. PR checks don't compile Swift, so a `signing: none` run on the branch must pass before merge.
   *On the iPhone:* tap with the app closed, in the background and open; a request older than 2 minutes; an update waiting; Focus; denied.

With slice 4, record an amendment in `docs/paper-notes-spec.md`; it replaces "Computers: the same with the file picker" in the camera-first A7.

## 10. Left out on purpose

- **QR code and scanning without sign-in.** Not asked for. It needs a second button, a public page, a guest API and a security review.
- **Apple's document scanner.** The best next step, but unproven here.
- **A status box inside the text.** It moves lines while you write.
- **"Allow the camera in Settings".** The browser gives no sign that the camera was refused.
- Note title on the phone or lock screen; text, checks or "Open note" on the phone.
- Choosing a phone, scan history, countdown, live pictures on the computer.
- Photo library on the phone; a file picker behind the computer's button.
- Android push, time-sensitive alerts, email or SMS links, websockets.

**Questions for the owner**
1. Stay signed in 90 days instead of 7? Applies everywhere. Without it, notifications stop after a week without opening the phone app.
2. OK that phones must be signed in, with no QR code?