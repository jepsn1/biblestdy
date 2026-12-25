# Design rollout: the rest of the site

The Notes pages have the look the owner approved. This is the plan for giving it to everything else. How it should look is in `docs/DESIGN.md`; this file only says what to do, in which order, and what to watch. It rests on an audit of every screen (2026-12-25, about 280 screenshots). Paths are under `apps/web/app/`.

**What the audit found, in one line:** every screen outside Notes still uses the older palette: thin outlines on same-coloured fills, "cards" darker than the page, stock grey shadows, capital labels, gold used for five different things, and "selected" shown in five different ways.

## Order

| # | Package | Size | Needs | You will see |
|---|---|---|---|---|
| 1 | Foundation: names, muted text, shared parts | M | – | almost nothing (that is the test) |
| 2 | Everything that opens on top: the shells | M | 1 | menus and dialogs across the app stop being flat |
| 3 | Base controls: field, switch, segments, small button | M | 1 | forms and settings look made on purpose |
| 4 | Landing bugs | S | – | four visible faults gone |
| 5 | Recently deleted | S | 1 | first whole page outside the reference |
| 6 | Sign-in and error pages | S | 1, 3 | the front door |
| 7 | Privacy and copyright | S | 1 | readable legal pages |
| 8 | Settings, More, account dialogs | M | 2, 3 | grouped cards instead of one long list |
| 9 | Small dialogs, style chooser, tours | M | 2, 3 | About grid without 27 boxes |
| 10 | Reader's Notes panel | S | 1 | matches the list beside an open note |
| 11 | Reader's header, phone bar, tools | M | 2, 3 | the screen people look at most |
| 12 | Selection menu, pill, share, verse card | M | 2 | |
| 13 | Book and translation pickers | L | 2, 3 | |
| 14 | Search (command palette) | M | 2, 3 | |
| 15 | Paper sheet and photo viewer | M | 2, 3 | |
| 16 | Open note: frame, photo, checks | M | 1, 3 | |
| 17 | Editor toolbar and block menu | M | 2, 16 | |
| 18 | Verses and topics under a note | L | 16 | |
| 19 | Note chips, chapter strip, page foot | M | 11 | |
| 20 | Landing page | L | all | its pictures of the app show the finished app |

1, then 2 and 3, come first. After that most packages can go in parallel, except where "Needs" says otherwise; two agents must not both edit `reader/note-panel-body.tsx` (16, 18) or `app.css`. One package = one pull request.

**Stop after 5 and show the owner** Recently deleted, one menu and one dialog, on phone and desktop. The rules for floats (DESIGN.md section 11) are decided but not yet approved.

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
   | row answer: `hover:bg-wash active:bg-wash-press` + inset focus ring | `notes-home`, `note-row`, and by hand in 5 reader files | `@utility row-answers` |
   | inset hairline between rows (a 9-class string) | `note-rows`, `pending-row` | `@utility row-hairline` |
   | chip: fill, press, down | `notes-home`, `note-row`, `topic-page`, `about-row`, `tag-chips`, `book-notes-panel` | a `Chip` component |
   | label 14/600 muted | `notes-home` | `@utility label` |

   `cn()` doesn't know custom utilities: a class meant to override one is settled by order in the CSS, not by order in the string. Test the overrides you use.
3. **Move shared parts** out of `notes/` to `components/`: `BackLink`, `PageTitle`, `SearchField` (its words and tour attribute become props), a `Card`, `IndexRow`, the status `Row`. `NoteGroup`'s heading layout without its Notes context.
4. **Add the new tokens** `bg-float` and `shadow-float` (one step above `shadow-lift`, same five layers in the same order), and register the shadow in `lib/utils.ts`. Starting values, light: ring, `0 2px 4px / 6%`, `0 8px 20px -4px / 10%`, `0 24px 48px -12px / 16%`; dark: about three times as strong.
5. **Small corrections to the Notes pages** where they contradict themselves: `ListSkeleton` stands on a card; pending rows 9 apart; chapter chips step to `wash-press` instead of stacking; side padding in px (`px-[12px]`, `p-[8px]`, `px-[40px]`); 32 above the testament labels (now 26); previews `max-w-[40rem]`; the skeleton stands still under reduced motion; on touch a button darkens once and doesn't also move 1px.

**Must not change.** Anything else on the Notes pages. The variant name `paper`.
**Check.** Notes shots before and after are identical apart from point 5. Muted text at least 4.5:1 on page, pane, raised, door and float, with and without `wash`, in four looks: add a test that computes it from the tokens. Reader text under a spotlight still reads (it uses the muted colour).

## 2. Shells (M)

**Goal.** Menus, popovers, dialogs and drawers lie on the page. The largest gain for the least code.
**Files.** `components/ui/{popover,dropdown-menu,dialog,alert-dialog,drawer,tooltip}.tsx`, `app.css` (MDXEditor popups). `bg-popover` is also written by hand in `reader/{selection-pill,annotation-editor,ref-typeahead,place-panel}.tsx` and `palette/command-palette.tsx`: change them in the same package or seams show.

**What changes.** DESIGN.md section 11 (menu, dialog, drawer, tooltip). One backdrop, no blur. Serif titles, left. Footer band gone. The drawer's bleed colour follows its surface. Delete `ui/sheet.tsx` and `ui/select.tsx`: nothing uses them.
**Must not change.** Drawer movement, snap points, nesting, safe areas. `modal={false}` where set. The phone's selection drawer covers at most half the screen, so rows there may be 44.
**Check.** Open every overlay once in all four looks. `ui/drawer.test.ts`, `lib/back-closes.test.ts`, `tools/review/tap-after-drawers.mjs`, `safe-area-shots.mjs`.

## 3. Base controls (M)

**Files.** `components/ui/{input,switch,toggle-group,toggle,checkbox,button}.tsx`, `components/hint.tsx`, `reader/settings-panel.tsx` (segments), `reader/more-sheet.tsx` and `app.css` (`.tgl`).
**What changes.** Fields as in `SearchField`; 48 high in forms. Segments with a raised chosen part. One switch; `.tgl` goes. Checkbox 18, corner 6. Key hints without a box. New button size `compact`. Give `button.tsx`'s base `answers-depth` instead of `transition-all`.
**Must not change.** The 44 floor on touch; 16px text in fields on phones (iOS zooms otherwise); "off" visible at 3:1.
**Check.** `lib/utils.test.ts`; keyboard through all segments and switches.

## 4. Landing bugs (S), any time

**Files.** `landing/landing.tsx`, `landing/visuals.tsx`.
- "Sign in" has no edge in light: raw `buttonVariants()` without `cn()`, so `border-transparent` wins.
- The hand-drawn underline misses its words when they wrap.
- The glow behind the headline is cut off hard under the header.
- At 200% text the phone page is 581 wide in 390.

## 5. Recently deleted (S)

**Files.** `notes/trash-view.tsx`.
**What changes.** `BackLink`, `PageTitle`, the 72rem column, one card per kind under a label, details in 14 muted (references no longer gold), Restore as `soft touch`, one serif sentence when empty.
**Must not change.** 30-day wording, restore and its notice, dropping a photo on the page.
**Check.** Beside the Notes home the title stands in the same place.

## 6. Sign-in and error pages (S)

**Files.** `routes/signin.tsx`, `components/error-page.tsx`, `routes/not-found.tsx`, `root.tsx`; `reader/reader-error.tsx` shares the message.
**What changes.** Sign-in: a raised card, 26rem, padding 32, title 32, body 16, field 48, full-width `paper touch`. On phones no card. Placed in the upper third so the form doesn't jump between its two steps. "Another e-mail" becomes the back link above the title. Language, privacy and owner in one quiet, wrapping row. Errors 14px, tied to the field, `role="alert"`. Error pages: centred, no card, `paper` and `raised`, `touch`. Give `ErrorScreen` a `ScrollArea` (large text can probably be cut off now; read in the code, not tested). New words for "An unexpected error occurred."
**Must not change.** Autofocus, `one-time-code`, code only in the app. `error-page.tsx` must not import `@biblestdy/shared` (it breaks prerendering).
**Check.** Sign in for real on dev by code and by link; keyboard up on a phone. It is the only way in.
**Blocked by.** Owner question 1 for Clean; go on with red.

## 7. Privacy and copyright (S)

**Files.** `routes/privacy.tsx`, `routes/copyright.tsx`.
**What changes.** The same header on both: `BackLink` left, logo right. Title 32, headings 20, body 16 in full ink, 40rem, 40 between sections. Copyright: a card per translation; the one linked to gets `bg-door` instead of a gold side line.
**Must not change.** Rights holders' lines word for word, the MIT notice, `#ABBR` anchors, `/privacy#paper`.
**Check.** `locales/trust.test.ts`; open `/copyright#WEB` and `/privacy#paper`.

## 8. Settings, More, account dialogs (M)

**Files.** `reader/{settings-panel,account-settings,more-sheet,support-links,panel-header}.tsx`.
**What changes.** `bg-page` inside, cards by group: Account, Reading, Notes, Support. One row style. No `Separator`. Log out and Delete account: serif title, no footer band, `touch` buttons.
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
**What changes.** A `bg-pane` foot instead of a line. Rows with `row-answers`; actions on hover and focus, one "…" on touch; no gold words on every row.
**Must not change.** Blue references, measured heights (`refs-height.test.ts`), the spotlight, undo rows, credit lines.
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
**Blocked by.** Owner question 6.

---

## Questions only the owner can answer

Until he does, use the default.

1. **Clean look:** the main button red everywhere (sign-in, landing, dialogs), as on Notes? Now black outside Notes. *Default: red.*
2. **Chosen tool in the reader:** a quiet tint, or keep solid gold? *Default: tint.*
3. **Phone reader:** Search is both at the top and at the bottom. Drop one? *Default: keep both.*
4. **Verse rows under a note:** actions hidden until you point at the row? *Default: yes, "…" on phones.*
5. **Editor:** drop heading levels 4 to 6 from the menu? *Default: keep.*
6. **Landing:** show "photograph your paper notes"? Only once it is switched on for everyone. *Default: leave out.*

## Evidence

"Before" shots from the audit: `/tmp/claude-1000/s/415726916035/scratchpad/ds/before/{front,reader,note-editor,overlays}/` (`d-` desktop, `p-` phone). That folder is temporary; if it is gone, make new ones with `tools/review/ui-shots.mjs`. Not captured in the audit: annotation editor, installed app, offline reader, photo dropped on an open note, first-use consent inside Settings.

## Starting prompt for a new agent

Paste this, with the number filled in:

```
You are reworking part of biblestdy (a Bible study web app) to the design its owner loves.
Do work package <N> from docs/design-rollout.md. Only that one.

1. Read CLAUDE.md, then docs/DESIGN.md in full, then "True for every package" and your
   package in docs/design-rollout.md. Open the pictures in docs/design/ and look at them.
   Check that the packages yours needs are merged. If not, stop and say so.
2. Work in your own git worktree on a new branch from main. Never edit /srv/apps/biblestdy
   (production is served from it). Never deploy, never touch the production database.
   Never use bare git stash.
3. Dev servers: API with PORT=<free> and BETTER_AUTH_URL=http://localhost:<web port>;
   web with API_PROXY=http://localhost:<api port> on its own port. PAPER_READER=fake.
   Sign in with tools/review/seed.sh (BASE and ORIGIN = your web URL) and
   EMAIL=delivered+<label>@resend.dev only.
   Stop your servers when done, by their process id.
4. Take "before" shots first: phone 390x844, then desktop 1440x900, in Paper and Clean,
   light and dark, plus 200% text. Danish is the main language.
5. Follow "How to rework a screen" in DESIGN.md. Looks only: no words, functions, order or
   behaviour change unless the package says so. Shared components before one-off classes.
   If the manifest has no rule for something, take the nearest one, and say so at the end.
   If the code and the manifest disagree, tell; don't guess.
6. Commit after each green step (author as in CLAUDE.md).
7. Judge your "after" shots with the 12-point checklist, beside the Notes home. Fix every no.
   Then: pnpm test, typecheck, lint, build, bundle:check, and the package's own checks.
8. Report: what changed, before and after side by side, what you left alone and why,
   questions for the owner. If you made or changed a rule, update docs/DESIGN.md in the
   same branch, and mark the package done in docs/design-rollout.md.
Don't push or open a pull request until the owner has seen the pictures and said yes.
```
