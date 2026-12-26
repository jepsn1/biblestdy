# Design rollout: the rest of the site

The Notes pages have the look the owner approved. This was the plan for giving it to everything else; all of it is built. How it should look is in `docs/DESIGN.md`; this file only says what to do, in which order, and what to watch. It rests on an audit of every screen (2026-12-25, about 280 screenshots). Paths are under `apps/web/app/`.

**What the audit found, in one line:** every screen outside Notes still uses the older palette: thin outlines on same-coloured fills, "cards" darker than the page, stock grey shadows, capital labels, gold used for five different things, and "selected" shown in five different ways.

## Order

| # | Package | Size | Needs | You will see |
|---|---|---|---|---|
| 1 | Foundation: names, muted text, shared parts. **Done 2026-12-25** | M | – | almost nothing (that is the test) |
| 2 | Everything that opens on top: the shells. **Done 2026-12-25** | M | 1 | menus and dialogs across the app stop being flat |
| 3 | Base controls: field, switch, segments, small button. **Done 2026-12-25** | M | 1 | forms and settings look made on purpose |
| 4 | Landing bugs. **Done 2026-12-25** | S | – | four visible faults gone |
| 5 | Recently deleted. **Done 2026-12-25** | S | 1 | first whole page outside the reference |
| 6 | Sign-in and error pages. **Done 2026-12-25** | S | 1, 3 | the front door |
| 7 | Privacy and copyright. **Done 2026-12-25** | S | 1 | readable legal pages |
| 8 | Settings, More, account dialogs. **Done 2026-12-25** | M | 2, 3 | grouped cards instead of one long list |
| 9 | Small dialogs, style chooser, tours. **Done 2026-12-25** | M | 2, 3 | About grid without 27 boxes |
| 10 | Reader's Notes panel. **Done 2026-12-25** | S | 1 | matches the list beside an open note |
| 11 | Reader's header, phone bar, tools. **Done 2026-12-25** | M | 2, 3 | the screen people look at most |
| 12 | Selection menu, pill, share, verse card. **Done 2026-12-25** | M | 2 | |
| 13 | Book and translation pickers. **Done 2026-12-25** | L | 2, 3 | |
| 14 | Search (command palette). **Done 2026-12-25** | M | 2, 3 | |
| 15 | Paper sheet and photo viewer. **Done 2026-12-25** | M | 2, 3 | |
| 16 | Open note: frame, photo, checks. **Done 2026-12-25** | M | 1, 3 | |
| 17 | Editor toolbar and block menu. **Done 2026-12-25** | M | 2, 16 | |
| 18 | Verses and topics under a note. **Done 2026-12-25** | L | 16 | |
| 19 | Note chips, chapter strip, page foot. **Done 2026-12-25** | M | 11 | |
| 20 | Landing page. **Done 2026-12-25** | L | all | its pictures of the app show the finished app |

1, then 2 and 3, come first. After that most packages can go in parallel, except where "Needs" says otherwise; two agents must not both edit `reader/note-panel-body.tsx` (16, 18) or `app.css`. One package = one pull request.

**Stop after 5 and show the owner** Recently deleted, one menu and one dialog, on phone and desktop. The rules for floats (DESIGN.md section 11) are decided but not yet approved; static mock-ups are in `docs/design/mock-floats.jpg`.

## True for every package

- Looks only. Words, order, functions, shortcuts, focus and routes stay unless the package says so.
- The document never scrolls. `ScrollArea` for everything that does. No toasts.
- Phone first: 390 wide, a thumb, `--corner-bottom`.
- Licence: Bible credit lines, `/copyright` links and use counting (`useFumsView`) stay wherever Bible text shows.
- Class strings count in the reader's first load (`pnpm bundle:check`, limit 350 KB). CSS in `app.css` doesn't: that is one reason for the utilities in package 1.
- **Check:** before and after shots in all four looks, on phone and desktop, and at 200% text; the checklist in DESIGN.md section 14; axe; then `pnpm test`, `typecheck`, `lint`, `build`, `bundle:check`. Below, "check" lists only what comes on top.

---

## 1. Foundation (M)

**Goal.** Other screens can use the look by name, and text stays readable when they do.
**Files.** `app.css`, `lib/utils.ts`, `components/ui/button.tsx`, `components/ui/skeleton.tsx`, `components/list-skeleton.tsx`, `notes/{list-parts,note-rows,notes-home,pending-row,topic-page,note-row}.tsx`, new files in `components/`.

**What changes**
1. **Muted text.** Move the two values from the `[data-notes-page]` rules into the theme tokens (Paper dark `oklch(0.7 0.02 85)`, Clean light `oklch(0.505 0.014 286)`) and delete the rules. Mind `.style-clean` nested in `.dark` and the `.force-light` parts.
2. **Name what is repeated by hand.** The reference has no utility for these:

   | Repeated today | Where | Becomes, e.g. |
   |---|---|---|
   | card recipe | `CARD` in `note-rows.tsx`; twice more in `paper/note-paper.tsx` with `rounded-field` | `@utility surface-card` |
   | row answer: `hover:bg-wash active:bg-wash-press` + inset focus ring | `notes-home`, `note-row`, and by hand in `notes/about-row`, `reader/from-paper-tool`, `reader/verse-button` | `@utility row-answers` |
   | inset hairline between rows (a 9-class string) | `note-rows`, `pending-row` | `@utility row-hairline` |
   | chip: fill, press, down | `notes-home`, `note-row`, `topic-page`, `about-row`, `tag-chips`, `book-notes-panel` | a `Chip` component |
   | label 14/600 muted | `notes-home` | `@utility label` |

   `cn()` doesn't know custom utilities: a class meant to override one is settled by order in the CSS, not by order in the string. Test the overrides you use.
3. **Move shared parts** out of `notes/` to `components/`: `BackLink`, `PageTitle`, `SearchField` (its words and tour attribute become props), a `Card`, `IndexRow`, the status `Row`. `NoteGroup`'s heading layout without its Notes context.
4. **Add the new tokens** `bg-float` and `shadow-float` (values in DESIGN.md sections 2 and 11) and `bg-track`; register the shadow in `lib/utils.ts`. Change `--destructive` to the three values in DESIGN.md section 2 ("Red"). Set Clean dark's depth tokens for `.dark .style-clean` too (a look inside a dark page), without catching `.force-light.style-clean`: the older token block for Clean shows how.
5. **Small corrections to the Notes pages** where they contradict themselves: `ListSkeleton` stands on a card; pending rows 9 apart, with the same hairline as notes; chapter chips step to `wash-press` instead of stacking; side padding in px (`px-[12px]`, `p-[8px]`, `px-[40px]`); 32 above the testament labels (now 26) and above "No book" (now 34); previews `max-w-[40rem]`; the skeleton stands still under reduced motion; on touch a button darkens once and doesn't also move 1px; a pressed `BackLink` turns full ink (`active:text-foreground`; now 4.43:1 and 4.18:1 in the light looks); `DoorBar` gets `forced-colors:border-t`.

**Must not change.** Anything else on the Notes pages. The variant name `paper`.
**Check.** Notes shots before and after are identical apart from point 5 and the new red. Muted text at least 4.5:1 on page, pane, raised, door and float, with and without `wash`, in four looks; the same for the red. Add a test that computes it from the tokens. Check the new red where it is used now: `grep -rn destructive`. Reader text under a spotlight still reads (it uses the muted colour).

## 2. Shells (M)

**Goal.** Menus, popovers, dialogs and drawers lie on the page. The largest gain for the least code.
**Files.** `components/ui/{popover,dropdown-menu,dialog,alert-dialog,drawer,tooltip}.tsx`, `app.css` (MDXEditor popups). `bg-popover` is also written by hand in `reader/{selection-pill,annotation-editor,ref-typeahead,place-panel}.tsx` and `palette/command-palette.tsx`: change them in the same package or seams show.

**What changes.** DESIGN.md section 11 (menu, dialog, drawer, tooltip). One backdrop, no blur. Serif titles, left. Footer band gone. The drawer's bleed colour follows its surface. Delete `ui/sheet.tsx` and `ui/select.tsx`: nothing uses them.
**Must not change.** Drawer movement, snap points, nesting, safe areas. `modal={false}` where set. The phone's selection drawer covers at most half the screen, so rows there may be 44.
**Check.** Open every overlay once in all four looks. `ui/drawer.test.ts`, `lib/back-closes.test.ts`, `tools/review/tap-after-drawers.mjs`, `safe-area-shots.mjs`.

## 3. Base controls (M)

**Files.** `components/ui/{input,switch,toggle-group,toggle,checkbox,button}.tsx`, `components/hint.tsx`, `reader/settings-panel.tsx` (segments), `reader/more-sheet.tsx` and `app.css` (`.tgl`).
**What changes.** `TextField` as in DESIGN.md section 6 (label, field, error), 48 high; `Input` loses its border and its `dark:` colours. `ghost` answers with washes and gets corner 10, `destructive` corner 10. Segments on `bg-track`. One switch; `.tgl` goes. Checkbox 18, corner 6. Key hints without a box. New button size `compact`. Give `button.tsx`'s base `answers-depth` instead of `transition-all`.
**Done besides.** `ui/toggle.tsx` and `ui/toggle-group.tsx` are gone; the segments are `components/segmented.tsx`. The settings' small buttons are `soft compact` and the desktop panel is 26rem wide (package 8 keeps both). All fields are 48 except the colour key's (package 11).
**Must not change.** The 44 floor on touch; 16px text in fields on phones (iOS zooms otherwise); "off" visible at 3:1.
**Check.** `lib/utils.test.ts`; keyboard through all segments and switches.

## 4. Landing bugs (S), any time

**Files.** `landing/landing.tsx`, `landing/visuals.tsx`.
- "Sign in" has no edge in light: raw `buttonVariants()` without `cn()`, so `border-transparent` wins.
- The hand-drawn underline misses its words when they wrap.
- The glow behind the headline is cut off hard under the header.
- At 200% text the phone page is 581 wide in 390.

**Done besides.** The landing's columns are container queries (`@min-[40rem]:`, not `sm:`) and its side padding is in px: package 20 keeps both. The pen strokes are dashed only while they are drawn; at rest the dashes left gaps in them.

## 5. Recently deleted (S)

**Files.** `notes/trash-view.tsx`.
**What changes.** `BackLink`, `PageTitle`, the 72rem column, one card per kind under a label, details in 14 muted (references no longer gold), Restore as `soft touch`, one serif sentence when empty.
**Must not change.** 30-day wording, restore and its notice, dropping a photo on the page.
**Check.** Beside the Notes home the title stands in the same place.
**Done besides.** The notice for a failed restore is the first one built by the rule in DESIGN.md section 11; the Notes pages still have theirs with a bottom border. Left: after a restore by keyboard, focus is lost with the button (it was before too).

## 6. Sign-in and error pages (S)

**Files.** `routes/signin.tsx`, `components/error-page.tsx`, `routes/not-found.tsx`, `root.tsx`; `reader/reader-error.tsx` shares the message.
**What changes.** Both follow DESIGN.md: "Short pages" (section 5), "A form on a page" and "A whole page is an error" (section 6); the mock-up picture in section 11 shows sign-in. In the second step "Use another e-mail" is the back link and takes the logo's place, so nothing moves. Language, privacy and owner: small links at the foot. Give `ErrorScreen` a `ScrollArea` (large text can probably be cut off now; read in the code, not tested). New words for "An unexpected error occurred."
**Must not change.** Autofocus, `one-time-code`, code only in the app. `error-page.tsx` must not import `@biblestdy/shared` (it breaks prerendering).
**Check.** Sign in for real on dev by code and by link; keyboard up on a phone. It is the only way in.

## 7. Privacy and copyright (S)

**Files.** `routes/privacy.tsx`, `routes/copyright.tsx`.
**What changes.** The same header on both: `BackLink` left, logo right. Title 32, headings 20, body 16 in full ink, 40rem, 40 between sections. Copyright: a card per translation; the one linked to gets `bg-door` instead of a gold side line.
**Must not change.** Rights holders' lines word for word, the MIT notice, `#ABBR` anchors, `/privacy#paper`.
**Check.** `locales/trust.test.ts`; open `/copyright#WEB` and `/privacy#paper`.

## 8. Settings, More, account dialogs (M)

**Files.** `reader/{settings-panel,account-settings,more-sheet,support-links,panel-header}.tsx`.
**What changes.** DESIGN.md section 11, "Settings and More" and "Settings row", on phone and desktop. Cards by group: Account, Reading, Notes, Help, Support, and Delete account alone at the end. Group names are new words: show them to the owner. No `Separator`. On desktop the panel already hangs under the header, 16 from the right edge, and never flips (done after the review of packages 1 to 5): keep that. Lucide icons instead of the cup and the arrow in `support-links.tsx`. Log out and Delete account: serif title, no footer band, `touch` buttons.
**Must not change.** Typing "delete" to confirm, focus going back, the coffee link as plain muted text (`docs/LICENSING.md`), that a failed save says so.
**Check.** 200% text on a phone; `PanelHeader` is shared with the Notes panel and the note: look at those too.

## 9. Small dialogs, style chooser, tours (M)

**Files.** `notes/{about-picker,new-note-choice,notes-tour}.tsx`, `reader/{style-chooser,color-names-dialog,shortcuts-dialog,compare-dialog,compare-picker,verse-picker}.tsx`.
**What changes.** About: chapter cells without boxes, `SearchField`, serif heading. Style chooser: choice cards; the coloured dashes go. Compare: space and inset hairlines, a visible title. Tours: `bg-float`, 16px text on phones, `compact` Next; the hole's corners follow its target (white slivers show now).
**Also a bug:** About doesn't mark the saved chapter when you read in a translation with other numbering (`sameAbout` compares `scheme`). Fix it with a test, in its own commit.
**Must not change.** Tour focus, typing and Esc; `data-tour` targets. Compare's credit lines.
**Check.** 150 psalms at 200% text; `notes/tour-steps.test.ts`; both previews in the chooser.

## 10. Reader's Notes panel (S)

**Files.** `reader/{book-notes-panel,book-notes,panel-header}.tsx`.
**What changes.** `bg-pane`, flat rows, `NoteGroup` headings in serif as in the list beside an open note (no capitals), verse chips, header line only when scrolled.
**Must not change.** Its width and handle: they decide the page breaks. Focus return.

## 11. Header, phone bar, tools (M)

**Files.** `reader/{reader-nav,tool-palette,colour-key,page-foot,place-chooser,translation-chooser,reader-error}.tsx`, `palette/palette-trigger.tsx`.
**What changes.** Header: `bg-page`, one hairline, no gold gradient, `compact` buttons, search as a field without a border. Tools and colour key: one `bg-raised shadow-control` strip; the chosen tool `bg-wash-current`; pen styles on the same kind of strip. Phone bar: `shadow-dock`.
**Must not change, to the pixel.** Header 46 high (now 1 gradient + 8 + 28 + 8 + 1 line; with 32 controls and no gradient the padding must make up the same 46). Tool strip 46 wide: 36 + 2×4 + 2×1 border; without the border the padding is 5. The gutter (3.75rem) is repeated in `app.css`, `reader/sheet-layout.ts` and `annotation-marks.tsx` (`EDGE`).
**Check.** Page breaks before and after are the same in five chapters, at 390, 1024 and 1440, at 100 and 200%. `sheet-layout.test.ts`.
**Blocked by.** Owner questions 2 and 3; go on with the quiet look and keep both searches.

## 12. Selection menu, pill, share, verse card (M)

**Files.** `reader/{selection-menu,selection-pill,share-menu,scripture-chip,annotation-editor,ref-typeahead}.tsx`.
**What changes.** Section 11's menu rule; an icon on every row; three lines become space. The pill: `bg-float shadow-float`, no border.
**Must not change.** Highlight colours. At most half the screen on a phone. Selection attributes and focus return.
**Check.** The menu flips and fits at the screen's edges with its taller rows; the pill's place is computed from its size.

## 13. Book and translation pickers (L)

**Files.** `reader/{place-chooser,place-panel,translation-chooser}.tsx`.
**What changes.** Straight columns, names 16 serif, labels in sentence case, "here" as `bg-wash-current`, chapter cells 40 (48 on touch), chosen translation tinted with a check.
**Must not change.** All 66 books findable at a glance; arrow keys follow the visual order.
**Check.** Keyboard only; 66 books at 200%; `place-filter.test.ts`.

## 14. Search (M)

**Files.** `palette/command-palette.tsx`, `palette/lazy-palette.tsx`.
**What changes.** The field's look, plain labels without icons and counts, 24 between groups, no rules, active row `bg-wash-current`.
**Must not change.** Listbox roles, full screen with "Cancel" on phones, result order. **Check.** `palette/*.test.ts`.

## 15. Paper sheet and photo viewer (M)

**Files.** `paper/{paper-sheet,consent,page-tray,reading-view,sheet-parts,photo-viewer,photo-view,pager}.tsx`, `paper.css`.
**What changes.** `bg-float` (in dark it is now darker than what is behind it). Start and consent as tall as their content, about 34rem wide; the tray keeps its size. The drawn sheets at the start. No dashes. Tools `soft`, "Next page" `raised`.
**Must not change.** Two equal buttons on the phone's start screen, the large drop area, consent wording, A8/A9/A11 in `docs/paper-notes-spec.md`.
**Check.** `tools/review/paper-flow.mjs`, all flows, sample reader only.

## 16. Open note: frame, photo, checks (M)

**Files.** `reader/{note-panel-body,note-panel,title-field,delete-confirm}.tsx`, `paper/{note-paper,compare-pane,check-strip}.tsx`, `notes/about-row.tsx`, `routes/notes.tsx`.
**What changes.** Text column 42rem for every note, wider only with the photo open (today text jumps between notes). Edge 20 on phones, 24 or more on desktop. A flat writing sheet on `bg-background`: no card. Fewer full-width lines. Delete question as a raised strip. The photo lies on `bg-pane`. "Drop into note" uses the lead card's look (`bg-over ring-2 ring-paper-accent`).
**Must not change.** At least 55% of a phone's screen is note text at rest. The editor's scroll structure (decision 23 in the spec). `data-measure`, `data-kb-hide`, `data-tour`.
**Check.** `paper-flow.mjs` with `ONLY=room`, then all of it.

## 17. Editor toolbar and block menu (M)

**Files.** `app.css` (`.mdxeditor`, `.note-dock`, `.verse-*`), `reader/{note-editor,dock-bar,from-paper-tool,verse-button}.tsx`.
**What changes.** 32 targets with 18 icons (now 20 in all), groups by space, on = `bg-wash-current`; block menu as a menu; the phone dock on `wash-fill` with `shadow-dock`.
**Must not change.** 48 on the dock; caret and keyboard behaviour; the library's hashed class names (match by stem).
**Check.** A real iPhone with the keyboard up; ask the owner. `dock-bar.test.ts`.
**Blocked by.** Owner question 5; keep all six heading levels until then.

## 18. Verses and topics under a note (L)

**Files.** `reader/{references-overview,tag-chips,note-extras,ref-removal}.tsx`, `notes/add-reference.tsx`.
**Since 2026-12-26** they end the note's own scroll as a card; the foot and its measured heights are gone (DESIGN.md "The open note").
**What changes.** A `bg-pane` foot instead of a line. Rows with `row-answers`; actions on hover and focus, one "…" on touch; no gold words on every row.
**Must not change.** Blue references, the spotlight, undo rows, credit lines.
**Blocked by.** Owner question 4; build it as described, and show him before merging.

## 19. Note chips, chapter strip, page foot (M)

**Files.** `reader/{annotation-marks,chapter-strip,page-foot}.tsx`.
**What changes.** Chips `bg-(--link-wash) rounded-chip` without outline, the same on phone and desktop. "Here" in the strip as a tint. Lucide icons in the foot instead of an emoji and "↗".
**Must not change.** Any height or width (a chip is 24 high): they decide page breaks and where chips stand. Brackets and pen marks: they are the user's ink.
**Check.** Page breaks as in 11. `strip-window`, `turn-still`, `note-marks` tests.

## 20. Landing (L)

**Files.** `landing/{landing,study-mock,visuals}.tsx`, `reader/style-chooser.tsx` previews if shared.
**What changes.** One page colour, sections apart by space. Cards by the recipe. `paper xl` and `raised xl`. FAQ as one card. The mock shows today's app (chips, round topics; no `#topics`, no window dots). Colour dots get a 44 touch area.
**Must not change.** The text and its calm tone; WEB as the only Bible text; API.Bible in the footer.
**Done besides.** `eyebrow` and the old button variants and sizes are gone: nothing used them after this. The glow behind the headline too (one page colour). For the owner: the FAQ still answers "Who can see my notes?" with "we never share data"; photos of paper notes do go to Anthropic (`locales/trust.ts` says so).

---

## Questions only the owner can answer

Until he does, use the default.

1. **Clean look:** the main button. **Answered 2026-12-25: black everywhere** (light with dark words in Clean dark), red only for deleting. Built: `--paper-accent` is `--primary` in all looks.
2. **Chosen tool in the reader:** a quiet tint, or keep solid gold? *Default: tint.* Built so.
3. **Phone reader:** Search is both at the top and at the bottom. Drop one? *Default: keep both.* Built so.
4. **Verse rows under a note:** actions hidden until you point at the row? *Default: yes, "…" on phones.* Built so; the owner hasn't seen it yet.
5. **Editor:** drop heading levels 4 to 6 from the menu? *Default: keep.* Built so.
6. **Landing:** show "photograph your paper notes"? It is on for everyone since 2026-12-25. *Default: yes, in package 20.* Built: a card after "How you study", which also says who reads the photo and that we ask first.

## Evidence

"Before" shots from the audit: `/tmp/claude-1000/s/415726916035/scratchpad/ds/before/{front,reader,note-editor,overlays}/` (`d-` desktop, `p-` phone). That folder is temporary; if it is gone, make new ones with `tools/review/ui-shots.mjs`. Not captured in the audit: annotation editor, installed app, offline reader, photo dropped on an open note, first-use consent inside Settings.

## Starting prompt for a new agent

For package 1, paste this as it is:

```
You are reworking biblestdy (a Bible study web app) to the design its owner loves: the look
of its Notes pages, for the whole site. Do work package 1, "Foundation", from
docs/design-rollout.md. Only that one. Don't ask before starting; where something is
undecided, take the default in the documents and say so in your report.

1. OWN WORKTREE. Never edit /srv/apps/biblestdy: production is served from it. The documents
   may not be on main yet, so choose the base like this:
     cd /srv/apps/biblestdy
     BASE=main; git cat-file -e main:docs/DESIGN.md 2>/dev/null || BASE=feat/design-system
     git worktree add .claude/worktrees/design-1 -b feat/design-1-foundation $BASE
     cd .claude/worktrees/design-1
     ln -s /srv/apps/biblestdy/apps/api/.env apps/api/.env     # dev settings, dev database
     pnpm install && pnpm --filter @biblestdy/shared build
2. READ CLAUDE.md, all of docs/DESIGN.md, then in docs/design-rollout.md "True for every
   package" and package 1. Open every picture in docs/design/ and look at it.
3. RUN IT on free ports (check with ss -ltn), for example 3191 and 5191:
     API: PORT=3191 BETTER_AUTH_URL=http://localhost:5191 PAPER_READER=fake \
          pnpm --filter @biblestdy/api dev
     Web: API_PROXY=http://localhost:3191 \
          pnpm --filter @biblestdy/web dev --port 5191 --strictPort
   Sign in as your own test user:
     EMAIL=delivered+design1@resend.dev BASE=http://localhost:5191 \
     ORIGIN=http://localhost:5191 tools/review/seed.sh <scratch>/cookies.txt
   The Notes pages need more than the one note it makes: add about ten with POST /api/notes,
   in several books of both testaments, some with a topic. Invented text only.
   Never use another e-mail address (the mail key is live). Stop your servers when done, by
   their process id, and delete the notes you made.
4. BEFORE SHOTS, with Playwright from a scratch folder (npm i playwright axe-core;
   tools/review/ui-shots.mjs shows how to set the cookie, look, language and text size):
   Notes home, a book, a topic, search, an open note; plus the reader and Settings, which
   share the tokens you change. Phone 390x844, then desktop 1440x900, in Paper and Clean,
   light and dark; phone also at 200% text. In Danish.
5. BUILD the five points under "What changes", in that order, one commit each (author as in
   CLAUDE.md). Points 1 to 4 must not change how the Notes pages look (the new red aside).
   Take the "after" shots and compare them pixel by pixel. Explain every difference.
6. CHECK: the package's own "Check", then pnpm test, typecheck, lint, build, bundle:check.
7. REPORT to the owner in plain words, with pictures: what changed, what he will notice
   (almost nothing: that is right), what you left alone, and questions. If you changed a
   rule, change docs/DESIGN.md too. Take away the [NEW] marks for what now exists, and mark
   package 1 as done in the Order table.
Never deploy, never touch the production database, never use bare git stash. Don't push or
open a pull request until the owner has said yes.
```

For another package, use the same text with these changes:
- The number and name of the package, also in the worktree, branch, e-mail label and ports.
- Step 1: check in the Order table that the packages yours needs are marked done and are in your base. If not, stop and say so.
- Step 4: every screen the package lists, with menus and dialogs open.
- Step 5: "Follow DESIGN.md section 13. Looks only: no words, functions, order or behaviour change unless the package says so. If the manifest has no rule for something, take the nearest one and say so. Judge your shots with section 14, beside the Notes home, and fix every no."
