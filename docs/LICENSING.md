# Scripture licensing — state + todos

Everything license-related parked here. NEXT-STEPS points at this file.

## Where we stand (2026-08-11, updated 2026-10-29)

| Translation | Status |
|---|---|
| **NIV 2011** | ✓ live via API.Bible key (Starter tier: non-commercial, 5k calls/mo, shared DB cache keeps quota low; Pro $29/mo when we charge) |
| **WEB, NKJV** | ✓ live, same key (WEB is public domain) |
| **NLT / CSB / NASB** | not on the key — request per-publisher in the API.Bible dashboard |
| **ESV** | not on API.Bible. Crossway's own ESV API (api.esv.org): free key for non-commercial, individuals OK. Needs a second provider + ESV-only cache ≤500 verses/half a book, "ESV" label, copyright page, esv.org link on every page showing ESV. 5k/day, 1k/h, 60/min. |
| **BPH (Bibelen på hverdagsdansk)** | ✅ **licensed 2026-11-13** via API.Bible (Biblica Global Bible Bundle, added to our Starter key on support's advice; id `20c3695eb7339cca-01`, © 2015 Biblica). Express licensing terms: free only while non-commercial + no AI/ML. Starter = max 3 licensed translations (NIV, NKJV, BPH; WEB is PD). Auto-surfaced by the `dan` language filter in the API.Bible provider. Direct-license fallback: `biblica-bph-permission-request.md` |
| **Bibelen 2020 / 1992 (Bibelselskabet)** | not publicly licensable; needs direct license → DBL → API.Bible. Email to rettigheder@bibelselskabet.dk pending (Danish draft: session 2026-07-08, or ask Claude to re-draft) |
| **Danish 1931/33** | public domain (the "old" one on YouVersion) — could self-host if we ever want a keyless Danish fallback |

Facts that matter:
- Biblica gratis quota = 500 verses — never enough for a reader; a license is genuinely required.
- Biblica licenses only *finished* products (pilot counts), display-only; audio + offline explicitly not licensable.
- Direct Biblica full-text licenses go to a **registered legal entity only**, not individuals → use the holding company if we go direct. Express route (via platforms) has no such note.
- Express licensing requires **no AI/ML features** and no monetization. VISION's AI credits would break it for NIV + BPH (and make ESV "commercial"). Decide before shipping AI.
- API.Bible: cached text must be refreshed every 30 days (FAQ: clear every 14 days or less); max 500 consecutive verses displayed (our 14-day cache + chapter pages fit).
- Any Danish bible that ever lands on our API.Bible key auto-surfaces in the picker (`apibible.provider.ts` language filter).

## API.Bible compliance (Starter plan) — how biblestdy meets it (2026-11-16)

| Rule | Where |
|---|---|
| FUMS on every chapter shown (ToS §3.3) | web `lib/fums.ts` reports shown chapters' `fumsToken` → `POST /api/fums/views` → `apps/api/src/fums` relays to `https://fums.api.bible/f3` (server-side: no device storage, no reader IP to a third party; dId/sId = HMAC of the sign-in session, no uId). Token cached with the chapter. Compare translations (#167) reports each (translation, chapter) it shows, once its text is on screen, and fetches only through the reader's chapter cache + reading quota. A clipping in a note (an annotation or a highlight torn out of the page) stores **no Bible text**: reference, translation, word span, mark, colour and the reader's own words. Its verses come through the same chapter query when it nears the screen, and are reported once it is on it. |
| Citation + link to api.bible (Starter) | reader running foot ("… · API.Bible"), Settings footer, landing footer, copyright page, Compare translations' foot |
| Copyright page linked from every page with Bible text (§7) | `/copyright` (public; lines verbatim from `GET /api/copyright` = API.Bible metadata, holders in `TRANSLATION_INFO.holder`); credit line, palette + note references, landing quote link there. Compare translations (#253): no per-block copyright lines — each block keeps its translation abbreviation (Biblica/HarperCollins accept the abbreviation after a quote) and the dialog has one quiet foot link "Bible text: copyright · Text via API.Bible" (`ScriptureCredit`) → `/copyright`. A note with clippings: the translation's abbreviation on each, and one `ScriptureCredit` line at the note's end |
| Cache ≤ 30 days (§11), cleared every ≤ 14 days (developer FAQ, §15); changes within 24 h of a written request (§11, §13.2), removals 72 h (§10.3), everything on termination (§10.2, §18.8) | `CachingScriptureProvider` (#248): memory (≤ 1 h) → Postgres `scripture_cache` (shared by every API process on the database; survives restarts) → API.Bible. **On demand only**: a row exists only for a chapter a reader opened or read ahead to — no warm-up job, no bulk fill (§8: no systematic extraction to populate databases). Refresh age 14 days (`SCRIPTURE_CACHE_TTL_DAYS`): past it the row is served once more while it refetches; hard ceiling 25 days, never served older. Purge one translation / everything (memory + DB): `tools/purge-scripture-cache.sh [bibleId]` (prod container; `API_PORT=3001` for dev); without a running API: `DELETE FROM scripture_cache`. A restart no longer purges. Text leaves only through the chapter endpoint (session + reading quota, §12) — no list/export of the cache. |
| Call budget (Starter: 5,000 calls/month, one key for prod + dev) | Every upstream call is counted per UTC day in `scripture_upstream_call` and logged (`ScriptureCache: upstream call …`). Over the soft cap (`API_BIBLE_DAILY_SOFT_CAP` 150, `API_BIBLE_MONTHLY_SOFT_CAP` 4,000) the reader's read-ahead (`X-Scripture-Prefetch: 1`) gets 204 for uncached chapters; real visits always fetch. Read: `tools/scripture-calls.sh`. One key, one app — never a second account/app to stretch the free tier (§9.6). |
| Copy/print ≤ 100 verses (§12) | `reader/copy-attribution.ts` `canCopy` + an inline notice (#257); `lib/print-limit.ts` blanks the text in print over 100; Compare translations: no copy at all since #253 (no Copy / Copy all buttons) and its text is not natively selectable. Clippings: every verse they show words of counts towards the print limit (`showVerses`); not selectable, and copying one gives the reference and the annotation only |
| Donations only as minor, non-intrusive links | support pop-up removed; quiet "Support biblestdy" links in Settings; "☕ Buy me a coffee" as plain muted text in the landing footer and the reader's running foot (end of the credit line where it fits, else its own third line under it — always shown, never displaces the credit or source; phones: own line under the chapter's foot) |
| No AI/LLM/TTS on licensed text (§9) | No text from API.Bible goes to a model: the paper reader is sent one photo and a fixed prompt, nothing else (2026-12-25). Whether having it at all is allowed is unanswered by API.Bible; owner accepted the risk for now (2026-12-25) — see "Paper notes" below. VISION's AI credits would break NIV/BPH/NKJV terms. |

Open: highlight/annotation `quote` columns store marked words of licensed text in our DB (palette search) — not refreshed by the 30-day rule; ask API.Bible or recompute from the cache.

## Paper notes: Claude reads photos (2026-12-25) — OFF in production until turned on

A user photographs their own handwritten page; Claude (Anthropic, `claude-sonnet-5-5`) copies it into a note. Spec: `docs/paper-notes-spec.md` §7–9.

**The gate.** Claude is used only with `PAPER_READER=claude` set. Unset = off in production, sample text in development. `ANTHROPIC_API_KEY` is already in both `.env` files; the key alone turns nothing on. The owner accepted the licence risk for now (2026-12-25); setting `PAPER_READER=claude` in production is still a separate go-ahead, after the list below.

What speaks against:
- The clause is wider than "don't send our text to a model": express licensing says *no AI/ML features* in the product (NIV, BPH), and NKJV's terms are read the same way. We send none of their text, but the app would have an AI feature.
- A photo can show a printed, copyrighted Bible page. It goes to Anthropic and is stored with the note. The prompt only keeps that text out of the note; the consent tip asks people to photograph their own notes only.

Ways out: a written yes from API.Bible/Biblica (and HarperCollins for NKJV), or dropping those translations, or leaving it off.

Before turning it on, also:
- [x] Owner accepts the risk for now, without asking API.Bible first (2026-12-25). Revisit if they object or the app goes commercial. Question to send then: "Users can photograph their own handwritten notes and an AI service transcribes them. No text from your API is sent. Does that break the no-AI terms for NIV, BPH, NKJV?"
- [ ] Owner: check Anthropic's data processing agreement for this account, and how long they keep images. `/privacy` says nothing about their retention until then (`apps/web/app/locales/trust.ts`).
- [ ] Someone who knows GDPR reads the consent text and `/privacy#paper` (notes can reveal religious belief: Art. 9, explicit consent).
- [ ] Spend cap in the Anthropic console, on top of `PAPER_DAILY_BUDGET_USD` / `PAPER_MONTHLY_BUDGET_USD`.

## Third-party data (not Scripture)

- **Versification map** (`packages/shared/src/versification-data.ts`, #166): verse counts + English↔original mapping lines derived from `eng.vrs` / `org.vrs` of SIL libpalaso (github.com/sillsdev/libpalaso), **MIT**, © 2007-2026 SIL Global. MIT requires the notice in copies: it sits in that file's `/*! … */` header and in `tools/versification/LICENSE-libpalaso.txt`; the production build drops comments, so the shipped app shows it under "Third-party notices" on `/copyright` (`routes/copyright.tsx`, #167). Regenerate with `tools/versification/build-data.mjs`.
- **Verse-number fixture** (`packages/shared/src/fixtures/verse-numbers.json`): verse numbers + bridge positions only, never text — read once from API.Bible by `tools/versification/verse-counts.mjs` (2026-11-16, ~1,100 calls on the shared key).

## Licensing todos

- [ ] **ESV**: get key at api.esv.org → `ESV_API_KEY` in dev + prod `.env`; then build ESV provider (issue #39).
- [x] BPH: added via API.Bible Global Bible Bundle 2026-11-13 (support@api.bible guided). Biblica form only needed if we go commercial / add AI.
- [ ] **Send Bibelselskabet email** (rettigheder@bibelselskabet.dk) — free non-commercial
      pilot license for Bibelen 2020, delivered via DBL → API.Bible.
- [ ] (when wanted) Request NLT/CSB/NASB access in the API.Bible dashboard.
- [ ] (when charging) API.Bible Pro $29/mo + revisit NIV/BPH terms commercially.
