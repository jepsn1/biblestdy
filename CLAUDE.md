# biblestdy — agent notes

Product vision: `VISION.md` (manifesto — stick to it). Stack + rationale: `STACK.md`. v1 PRD: issue #1; slices: issues #2–#13 (#2, #3 done).

**Sign-off ritual:** when Marcus signs off (or asks to wrap up), update `NEXT-STEPS.md` (state line, homework, queue, watch-outs) and this file if conventions changed, commit + push everything. `NEXT-STEPS.md` is the session-to-session baton — keep it current.

## Dev

- Node ≥22.22 required (`nvm use`; system node 20 breaks React Router 8). pnpm 10 workspace.
- `pnpm dev` — builds shared, runs web (5173) + api (3001, prefix `/api`, proxied in dev). Port 3000 is often taken by another project.
- Dev server reachable from LAN (`http://192.168.18.7:5173`) and WAN at **https://dev.biblestdy.com** behind caddy basic_auth (user `marcus`, password: `/srv/infra/compose/.dev-password`). Vite binds 0.0.0.0; UFW walls off WAN.
- `pnpm test` / `pnpm typecheck` / `pnpm lint` — must be green before commit. CI mirrors these.
- **Commit often**: checkpoint after every green iteration (feature step, refactor, tuning round) — small commits we can roll back to, not one multi-feature diff at sign-off. Don't wait for design approval to commit; approval gates the milestone, not the checkpoint.
- `packages/shared` emits CJS to `dist/` — **rebuild (`pnpm --filter @biblestdy/shared build`) after editing it**, or api/web see stale exports. Vite prebundles it (`optimizeDeps.include`).

## Prod

- Self-hosted at **biblestdy.com** (see STACK.md Deploy; server manual = jepsn1/infra AGENTS.md). Deploy: `make deploy` in `/srv/apps/biblestdy`.
- API = container `biblestdy-api` on docker network `web`, no published ports; SPA = static `apps/web/build/client` served by infra Caddy (`/api/*` proxied to the container).
- Second domain **wellwornbible.com** shows the same app (2026-12-25). Root `.env` `WEB_HOSTS` (comma-separated hosts) lists domains besides `BETTER_AUTH_URL`; sign-in, emailed link and cookie follow the visitor's domain (`auth/web-hosts.ts`), so each domain has its own login. A new domain = Caddy site file + `WEB_HOSTS`. The app shell and OTA stay on biblestdy.com.
- Envs: root `.env` = prod (compose env_file), `apps/api/.env` = dev. DBs on shared postgres: prod `biblestdy`, dev `biblestdy_dev` — dev `db:push` can never touch prod.
- Auth emails via Resend in prod AND dev (`RESEND_API_KEY` in root `.env` / `apps/api/.env`). No key -> link/OTP print to console. Dev sign-in: use the emailed OTP code (dev magic links point at localhost — expected). Sender domain must stay verified at resend.com/domains.
- **Test servers never send real mail:** start them with `RESEND_API_KEY=` (empty), read the code from the log or dev `verification` table, reuse the session cookie. Resend's daily limit is shared with live sign-ins.

## Conventions

- **Name (2026-12-25):** everything a user reads says **Well-Worn Bible** (`APP_NAME`, locales, e-mails; English also in Danish; addresses in help texts = wellwornbible.com). Under the app's icon: **Well-Worn** (Info.plist, strings.xml, web manifest). `biblestdy` stays in repo, packages, keys, DB, app ids, Capacitor's `appName` (part of the native fingerprint: changing it cuts installed apps off from OTA), API/OTA origins and the sender address.
- **Terminology (2026-07-09, everywhere — UI, code, DB, API):** *annotation* = short handwritten scribble anchored to a span (circle/bracket + placed box, table `annotation`, `/api/annotations`); *note* = standalone markdown document (side-by-side editor, table `note`, `/api/notes`). "Doc"/"full note" are dead terms. Notes live at `/notes` (list + editor) and beside the text (reader Notes panel); a note has 0..n references (anchors) and topics — plan + phases in `docs/notes-plan.md`. The *open note* = the one you are working in, one at a time (`reader/open-note.ts`, `docs/open-note-spec.md`): marked verses go straight into it.
- **Phone tabs (below 640 wide; spec `docs/phone-tabs-spec.md`, code `apps/web/app/tabs/`):** Read, Notes, Settings and Search are pages with a floating bottom row (`TabBar` in root). Use `useTabPhone()` for "is it this layout", not `useIsMobile` (768). Leave room with `--bar-top` / `--bar-bottom` (or `barSpace()`), never a fixed number. Full-screen view = `useHideTabBar()`. Messages: `postNotice("page", …)`; on phones the one line over the tabs shows it. Place kept per tab: `useTabSpot`. Drawers and dialogs close on Back by themselves; opening a page from one that isn't a plain link = `leaveOpen(() => navigate(…))`.
- **Terminology, paper notes (2026-12-25; spec `docs/paper-notes-spec.md`):** *paper* / *papir* = the feature's word in code and for the pages. What the user does is **scan**: "Scan paper note" / "Scan papirnote" (Marcus, 2026-12-27); never "photograph", "take a photo", "from paper" or "AI" in the UI. *Paper page* = one photo of a handwritten page (`paper_page`); the reader's Bible pages are *chapters*. *Reading* = 1–6 paper pages that become one note, or text added to one (`paper_reading`, `/api/paper`). *About* = one book a note was put under (`note.about_*`; a chapter only from a photographed heading or an older note), chosen by the user, never guessed and never asked for. A note stands under every book it cites **plus** that one (`shelvesOf`); in the UI it is "Put under a book…", never "about". *Check* = a question about a reading's result (word, unreadable, verse, book), stored beside the note, never in its text.
- **Scan with the phone (2026-12-27; spec `docs/phone-scan-spec.md`):** on a computer the scan button never opens a file picker, it asks the user's phone (*scan request*, `paper_request`, `/api/paper/requests`); the phone only delivers pages (`paper/phone-scan.tsx`), the note stays on the computer (`paper/asked.ts`, `ask-phone.ts`). Notifications: `apps/api/src/push`, `APNS_KEY_ID` + `APNS_PRIVATE_KEY`; the iPhone half is in the app target (`PhonePush.swift`, from 1.3.0), outside the native fingerprint: web code asks `isPluginAvailable("PhonePush")` first.
- **Paper reader:** `PAPER_READER=claude|fake|off`; unset = off in prod, fake in dev. Prod runs `claude` since 2026-12-25 (Marcus's decision; the licence question in `docs/LICENSING.md` is still open); tests and browser scripts use `fake`. Users' photos and their text never enter the repo, fixtures, screenshots or logs.
- What we promise about personal data = `apps/web/app/locales/trust.ts` (`/privacy`, Settings). Change retention, backups or what is sent → change it there too.

- Commits: author `jepsn1 <jepsn1@users.noreply.github.com>` via `git -c user.name=... -c user.email=...` (gh CLI v2.4 = single account; owner login is jepsn1, work login mk-logbuy gets overwritten — see memory).
- Deep modules (Reference, Anchor, Annotation graph, Connections, Scripture provider) live behind small interfaces with isolated Vitest behavior tests — no browser/DB/live API in tests.
- shadcn here is the **Base UI** variant: components use `render={<Link…/>}` not `asChild` (Button still has asChild-style usage via render). Add components: `pnpm dlx shadcn@latest add <name>` in `apps/web`.
- **Scrolling UI: always the `ScrollArea` component** (`~/components/ui/scroll-area`), never raw `overflow-auto`/`overflow-scroll` (Marcus, 2026-07-09).
- Design system: dark-first tokens in `apps/web/app/app.css` (warm charcoal / parchment / gold). Scripture = Literata (`font-serif`), UI = Geist, data-readouts = Geist Mono. Light theme = future `.light` override.
- **UI direction: align with Notion's craft (Marcus, 2026-12-25, app-wide).** **Read `docs/DESIGN.md` (the manifest) before ANY UI change**; what still has to be reworked, and in which order: `docs/design-rollout.md`. Clean, simple, but polished and deep: "you can almost eat the UI". Never flat ("made in Paint"), never more clutter. Take from Notion the *finish*: soft layered surfaces (tone + hairline ring + faint shadow, not bare outlines), quiet hover/press/focus states on everything clickable, tight type hierarchy, even spacing, small well-drawn icons, calm short motion. Few divider lines; group with space and surface. Keep our own identity: paper/charcoal tokens, Literata, gold. Don't copy Notion's logo, illustrations or exact colours. Plain words in UI text ("Drop note image here", not "Lay your page here"). Use the "Depth" tokens in `app.css` (`bg-raised`, `bg-wash*`, `shadow-rest`/`control`/`lift`, `rounded-card`/`control`/`chip`) and the `raised`/`soft` buttons, not one-off values.
- Annotations must anchor to `(translation, passage, word-span)` of verse text only — section headings (`Chapter.sections`) are editorial and never anchorable.

## Scripture

- Provider seam: `apps/api/src/scripture/provider.ts`. No `API_BIBLE_KEY` env → FakeScriptureProvider (real WEB fixtures: JHN.3, GEN.1, PSA.23 + sample sections). With key → ApiBibleProvider + 24h cache.
- API.Bible: Starter tier non-commercial, 5k calls/mo. Compliance (FUMS relay, /copyright page, api.bible citation, 25-day cache ceiling + `tools/purge-scripture-cache.sh`, 100-verse copy/print cap, no pop-ups for support): `docs/LICENSING.md`. Any new surface showing Bible text must report FUMS (`useFumsView`) and link `/copyright`. Modern Danish (Bibelen 2020/1992) is NOT publicly on API.Bible — path is Det Danske Bibelselskab license → DBL access linked to API.Bible account (email drafted to rettigheder@bibelselskabet.dk). Bibelen på hverdagsdansk also absent from public picks.

## No body scroll — EVER, app-wide (Marcus, 2026-08-11)

The document never scrolls: `html`/`body` are locked in `app.css` (height 100%, overflow hidden, overscroll-behavior none — also kills the iOS PWA rubber-band). Every route is a fixed `h-dvh` viewport; anything that scrolls does so in an internal `ScrollArea`. Reader specifically is paginated (`PaginatedChapter`): fixed-height CSS columns, translateX per spread — any new reader UI must fit the viewport.
