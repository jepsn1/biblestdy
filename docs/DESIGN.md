# Well-Worn Bible: design manifest

(The repo is still called biblestdy.)

Well-Worn Bible looks like good paper on a tidy desk. The page is a calm, warm cream. What belongs together lies on slightly lighter sheets with rounded corners, a hair-thin edge and a soft shadow, so you can see that they lie *on* something. The names of books and notes are set in a book typeface; buttons and small facts are in a plain, modern one. There is one strong colour, and it marks the one thing you most likely came to do. Everything you can press answers softly when you point at it. From Notion we take the finish: quiet surfaces, faint grey-brown tints instead of boxes, few lines, small tidy icons, space doing the work of dividers. We are deliberately not Notion in five ways: warm paper instead of white, a book typeface for content, lists on raised cards instead of a flat page, bigger things to press, and buttons with words on them.

**Read this before any UI change.** How the rest of the site got this look, package by package, is in `docs/design-rollout.md`.

**The reference** is the live Notes home, a book's page, a topic's page and the search on `/notes`. Since the rollout (December 2026) every screen follows these rules; when two disagree, the reference is right.

| | |
|---|---|
| ![Notes home](design/home-desktop.jpg) | ![A book's page](design/book-desktop.jpg) |
| ![Search](design/search-desktop.jpg) | ![Dark](design/home-desktop-dark.jpg) |
| ![Clean look](design/home-desktop-clean.jpg) | ![Phone](design/home-phone.jpg) ![Book, phone](design/book-phone.jpg) ![Clean dark, phone](design/home-phone-clean-dark.jpg) |

(The drop card now says "Slip billede af din note her" / "Drop note image here"; in the pictures it has older words. For words, `locales/*.ts` is right.)

**How to read the rules.** Values are px at 100% text size. Paths are under `apps/web/app/`. "Notion" means general knowledge of Notion, not something measured.

## 1. Principles

1. **Depth, never outlines.** A thing stands out by being lighter than what it lies on, with a hairline edge and a soft shadow. Never by a border alone.
2. **One main action.** One filled button in view (the page behind an open dialog doesn't count). Everything else is quieter.
3. **Space before lines.** Groups are separated by 32px of nothing.
4. **Content in serif, controls in sans.** You see at once what is yours and what is the app.
5. **Everything pressable answers**, quickly and quietly. Nothing else moves.
6. **Phone first.** Design for a thumb, then give the desktop more room.
7. **If it isn't needed, it isn't there.** Polish means finishing what is there, not adding.

## 2. Surfaces and tokens

All tokens live in `app.css` (search for "Depth"). Use the class; never a raw colour, never `dark:` colours per component.

### Surfaces, from low to high

| Class | Use | Paper light | Clean light | Paper dark | Clean dark |
|---|---|---|---|---|---|
| `bg-pane` | side list beside open content | #f0ede4 | #f3f3f4 | #18140f | #101013 |
| `bg-page` | a screen of lists, settings, forms | #f6f3eb | #f6f6f7 | #120f0b | #09090b |
| `bg-background` | "the sheet": Scripture and the open note, read or written at length | #f6f3eb | #ffffff | #120f0b | #09090b |
| `bg-raised` | card; a field with focus | #fdfbf6 | #ffffff | #1f1b16 | #19191c |
| `bg-door` | the one card a screen points you to; the card a link led to (with `shadow-lift`, because it is white in Clean light) | #fef9ed | #ffffff | #241e15 | `oklch(0.235 0.006 286)` |
| `bg-over` | that card with a file held over it | #fbf2db | `oklch(0.955 0.002 286)` | #322817 | `oklch(0.255 0.006 286)` |
| `bg-button` | the `raised` button | as raised | as raised | #2e2922 | #27272b |
| `bg-float` | menu, popover, dialog, drawer | as raised | as raised | `oklch(0.25 0.013 78)` | `oklch(0.245 0.006 286)` |

- Higher is lighter, in dark too. A dialog darker than the cards behind it is wrong.
- The pane is darker than the page in light, lighter in dark. Use the token, never "one step darker".
- `bg-card`, `bg-popover`, `bg-muted`, `bg-accent`, `bg-secondary` are the older palette. On Paper light, `card` is *darker* than the page. Don't use them on reworked screens. (`bg-accent` is an old grey, not the accent colour.)

### Edge and shadow (one token does both)

| Class | Only for |
|---|---|
| `shadow-rest` | cards |
| `shadow-control` | `raised` button at rest; a toolbar that floats; the capsules at the top of a phone |
| `shadow-lift` | `raised` button hovered; the door card with a file over it; the card a link led to |
| `shadow-press` | a button held down |
| `shadow-dock` | a bar fixed to the bottom; a drawer (its shadow falls upwards) |
| `shadow-accent` | the filled button |
| `shadow-danger` | the red button |
| `shadow-float` | menu, popover, dialog; a phone's bottom row |

- Each has its edge built in: a 1px ring in `--hair` (`shadow-accent`, `shadow-danger`: a darker accent, a darker red; `shadow-dock`: only a line on top). Never add `border` or `ring-1` to it. Never use Tailwind's `shadow-sm/md/lg`.
- Cards never lift on hover; their rows tint.
- `shadow-accent-lift` exists but is unused. The filled button changes its fill on hover, it doesn't lift.
- High contrast mode removes shadows, so anything with one also carries `forced-colors:border`.

**The card recipe:** `surface-card` (= `rounded-card bg-raised shadow-rest forced-colors:border`), or `<Card>` in `components/card.tsx`, which adds the 8 round the rows. For another corner, surface or shadow write it beside: `surface-card rounded-field`.

- One card per group. Never one per row, never a card in a card.
- Titles, group labels, counts, back links, empty text and lists in a pane stand straight on the surface.

### Tints ("washes")

Translucent ink over whatever is below: warm brown on Paper, text colour on Clean.

| Class | Strength | Use |
|---|---|---|
| `bg-wash` | 6% (Clean light 4.5, dark 5) | row hover; field at rest |
| `bg-wash-fill` | 8% | chip and `soft` button at rest |
| `bg-wash-current` | 9% | where you are; field hover |
| `bg-wash-press` | 13% | row pressed; chip and `soft` hover |
| `bg-wash-down` | 18% | chip and `soft` pressed |

- Muted text is fine on `wash` and `wash-fill`. On `wash-current` and stronger it turns `text-foreground`.
- `bg-track` is the groove of a segmented control: 8% ink in light, black at 25% in dark, so the chosen part is always the lighter one.
- Don't stack washes (a fill with another fill on hover). Go up one step in the table.

### Hairlines

`bg-hair`, 1px. Three places only:
- between **multi-line** rows on one card, inset to the text; hidden around the current row
- the right edge of a pane (`border-r border-hair`)
- under a fixed header or over a fixed footer, once content scrolls beneath it

Never between one-line rows, groups, or a heading and its content.

### Corners: by what a thing is

| Class | px | For |
|---|---|---|
| `rounded-chip` | 6 | verse chip, menu row, checkbox, key in the shortcuts list |
| `rounded-control` | 10 | button, row in a card |
| `rounded-field` | 12 | text field, menu |
| `rounded-card` | 16 | card, popover panel, dialog, top of a drawer |
| `rounded-full` | – | topic chips, avatars, switches |

Nested corners follow each other: menu 12 with 6 padding gives rows 6; card 16 with 8 padding gives rows about 10.

### The accent

`paper-accent`: gold on Paper, **black on Clean** (near white with dark words in Clean dark). Decided by the owner 2026-12-25. It is always the same colour as `--primary`, so buttons, switches, ticks and the logo are one colour and a screen has one main colour. It is used for the filled button, small status icons, the drop ring, the ring round a chosen choice card and the ink in the drawing. Never for headings, counts, links, chevrons or "you are here", with one exception the owner chose (2026-12-25): the filled icon of the tab you are on in a phone's bottom row. Its word stays full ink and its piece is a tint. For the main button use the variant, not `bg-primary`: the variant brings edge, shadow and the steps. The steps go towards `--accent-step`: darker, but lighter in Clean light, because black can't get darker. (The variant is called `paper`. Don't rename it `accent`: that name is taken by the old grey.)

### Red

Only for deleting and for an error in a form. Logging out isn't deleting: a `soft` button in Settings, the main button in its dialog. Red ink stays in one more place, the section headings in the Bible text (`--passage`). In a note, a quote's bar and the words a check asks about are `--note-mark`: that red on Paper, ink on Clean. `--destructive` is Paper light `oklch(0.53 0.18 25)`, Clean light `oklch(0.54 0.2 26)`, Paper dark `oklch(0.7 0.17 25)`; Clean dark `oklch(0.704 0.191 22)`. All hold 4.5:1 on page, pane, card and float, also under `bg-wash` (`lib/contrast.test.ts`). A red row stays red on hover (`bg-wash`) and turns full ink while pressed.

### The logo

`Logo` in `components/logo.tsx`: the mark (a b with a ribbon) and "Well-Worn Bible" in Literata 600, in every look. It is the one place that names a font: a sign, not text. Never write the name in another face beside the mark.

## 3. Type and hierarchy

### Two voices

- `font-serif` = **content**: page titles, group headings, names in rows, previews, dialog titles, empty and error sentences. It is a role: Literata on Paper, Geist on Clean. Never name a font.
- Default sans (Geist) = **the app talking**: buttons, back links, fields, counts, dates, chips, menus, settings.

### Roles

| Role | Classes | Size/line | Colour |
|---|---|---|---|
| Title of a main section, desktop | `font-serif text-hero font-medium` | 44/52 | foreground |
| Any other page title; section title on phone | `font-serif text-display font-medium` | 32/40 | foreground |
| Heading of the lead card, a dialog, a drawer | `font-serif text-title font-medium` | 24/32 | foreground |
| Row that is only a name | `font-serif text-lead font-medium` | 20/28 | foreground |
| Row title with text under it | `font-serif text-reading font-semibold` | 18/28 | foreground |
| Group heading (a chapter, a book, topics) | `font-serif text-reading font-medium` | 18/28 | muted |
| Label over a column, a field, a settings group, a menu group | `label` (= `text-control font-semibold`, muted) | 14/20 | muted |
| Preview | `font-serif text-phone` | 16/24 | muted |
| Row in settings | `text-phone` | 16/24 | foreground |
| Text under a dialog's title | `text-phone` | 16/24 | muted |
| Empty or error sentence | `font-serif text-reading` | 18/28 | muted |
| Long text about the app (privacy, terms) | `text-phone` | 16/24 | foreground |
| Count under a title, helper line, back link, field text | `text-phone` (back link `font-medium`) | 16/24 | muted; typed text foreground |
| Row detail: date, count | `text-control` | 14/20 | muted |
| Page button / smaller button | `size="xl"` / `size="touch"` | 18/28, 16/24, medium | by variant |
| Topic chip / verse chip | `text-phone` / `text-control`, `font-medium` | 16/24, 14/20 | foreground |

- Sizes come only from the tokens; lint rejects anything else. `text-phone` is 16px everywhere, not only on phones. `text-list` (13) and `text-meta` (12) are for dense chrome and licence lines, not for pages.
- Weights: 400 to read, 500 for names and buttons, 600 only beside weaker text. No 700, except inside a note (owner, 2026-12-27): its title and headings are 700 and bold words 600, so a bold line under a heading never outranks it; a heading has 20–28 above and at most 8 below. No `tracking-*` or `leading-*`.
- Muted is `text-muted-foreground`. Never fade text with opacity (lint).
- No capitals. Small headings are the 14/600 `label`.
- Counts and dates: `tabular-nums`.

### What the eye meets

1. **Where am I**: one `h1`, the largest text on the page. 
2. **What can I do**: one filled button.
3. **What is here**: names in full ink, all around them muted.

Rank by size, *or* by weight plus colour. Never by a rule, capitals or the accent.

### Length

- Previews `line-clamp-2`, at most `max-w-[40rem]`. (Not `ch`: 68 of them is about 100 characters on Clean.)
- Text to be read: `max-w-[36rem] text-pretty`; long documents `max-w-[40rem]`. Short headings `text-balance`.
- Row titles `line-clamp-2 break-words`, without `hyphens-auto`: a cut title would end in "spe-…". Three lines on a phone where the title is all there is to choose by (Recently deleted). Bible words standing as a title: weight 400. Page titles, buttons and chips wrap and are never cut. `truncate` only on back links.
- Details are joined with " · ". Dates and counts never break.
- At most three chips in a row, then "+2".

## 4. White space and sizing

| px | Between |
|---|---|
| 2 | one-line rows |
| 4 | a title and what explains it |
| 8 | card edge and rows; chips; label and field; field and its error |
| 10 | a heading and its card |
| 12 | row edge and text; button and button (8 in a narrow pane); search and its list |
| 20 | card edge and text; the last field and the button; dialog padding on phones |
| 24 | text and buttons on a lead card or in a dialog; dialog padding |
| 28 | page blocks (header, lead card, list) |
| 32 | groups; columns |
| 40 | desktop page margin |
| 64 | the end of a desktop page |

Off the scale only: 6 inside a small component, 9 between multi-line rows (room for the hairline).

**Two vertical lines hold every page together:**
1. **Edge line**: title, cards and fields start at the same x. The back link's box starts 8 to the left (`-ml-2`) so its arrow sits on the line.
2. **Text line**: card edge + 20 (card 8 + row 12). Dates and chevrons end 20 from the right edge.

Which line for words *outside* a card? Titles, serif group headings, single sentences and page footers: the edge line. Only the small 14/600 label over a card: the text line (`px-[20px]`). The lead card is the one exception: its text starts at 40 (24 when narrow; the phone's slab 20).

The 8 + 12 split lets the hover tint reach past the text, as in Notion. Never `p-5` on a card.

### Heights

| px | What |
|---|---|
| 56 | page buttons (`xl`), one-line rows (`min-h-14`) |
| 48 | `touch` buttons, fields, topic chips, back link, phone menu rows |
| 36 | desktop menu rows, tool buttons |
| 32 | verse chip (touch area 48), `compact` button with a mouse (44 on touch) |
| 76 / 64 | smallest note row / status row (real note rows are 104 to 202) |

- New touch targets are 48. 44 is the floor, only where 48 can't fit.
- **Heights are minimums** (`min-h`), so labels can wrap at large text.
- **Side padding in px, not rem** (`px-[12px]`, card `p-[8px]`, page `px-[40px]`): it must not double at 200% text.

## 5. Layout

- **The document never scrolls.** `h-dvh` shell; scrolling only in `ScrollArea` > `ScrollContent`.
- **Column:** `@container mx-auto flex w-full max-w-[72rem] flex-col gap-7`. List screens keep this frame even with little in it, so the title doesn't jump between pages. Prose: `max-w-[40rem]`. Anything narrow (sign-in, error page, dialog, settings panel): `26rem`, the one narrow width.
- **Margins:** phone `px-[min(1.25rem,24px)] pt-2` (20), desktop 40, `pt-4 pb-16`.
- **Edges of the screen:** `--safe-top/left/right`; every bottom edge `--corner-bottom` (it clears the rounded glass), never `--safe-bottom`.
- **Header:** back link (or the logo, when there is nowhere to go back to: same 48 high row), 4, title, 4, count or one line of text. One tool may stand at the title's right (`flex flex-wrap items-end justify-between gap-x-8 gap-y-4`) and wraps under it when tight.
- **Columns:** container queries, never `lg:`. `@min-[60rem]`: two columns with 32 between, or an 11rem margin holding the group heading beside its card. `@min-[40rem]` on a row: details move up to the title's line. `max-md:` and `useIsMobile` only choose the phone or desktop shell.
- Two columns: `items-start`. A short card ends early.
- **Short pages** (sign-in, not found): the same left-aligned header, not centred text. On desktop the column starts `18dvh` down and grows downward, so the title stands still from step to step. On phones it starts at the top like any page. Always inside `ScrollArea`. Built: `ShortPage` and `LogoRow` in `components/short-page.tsx`.
- **Long text about the app** (privacy, copyright): `ProsePage` in `components/prose-page.tsx`. Way back left, logo right, title, parts 40 apart, the way back again at the end.
- **Phone:** main buttons stacked, full width, 12 apart; one card for the whole list; column labels `sr-only`.
- **Beside open content:** 24rem `bg-pane`, padding 20, no cards, rows `-mx-[12px]` so text meets the title's line.
- **200% text:** columns become one, drawings go first, nothing scrolls sideways at 390 wide.

## 6. Components and states

Use these; don't build look-alikes. Always merge classes with `cn()`. (A raw `buttonVariants()` on a link needs `cn()` too, or `border-transparent` wins over the variant.) A new size, shadow or radius token must be added to the lists in `lib/utils.ts`, or `cn()` drops it. `cn()` doesn't know our own utilities (`surface-card`, `row-answers`, `row-hairline`, `label`): a Tailwind class beside one wins by its place in the CSS, wherever it stands in the string.

### Buttons: `components/ui/button.tsx`

| Variant | For | Rest → hover → pressed |
|---|---|---|
| `paper` | the main action, one in view | accent → 9% darker → 16% darker, flat (Clean light: lighter) |
| `raised` | second action on a page or the door card | `shadow-control` → `shadow-lift` → tinted, flat |
| `soft` | any action inside a card, dialog or pane | 8% → 13% → 18% ink |
| `ghost` | the way out beside "Save" ("Cancel"); a question's way out is `soft` | nothing → `wash` → `wash-press`; muted or red words turn full ink while pressed |
| `destructive` | the last step of a deletion; stands *instead of* `paper` | solid red with `shadow-danger` → 9% darker → 13% darker (more is too dark for its words in the dark looks) |

- Sizes: `xl` on pages; `touch` in cards, dialogs, forms, panes; `door` for a big choice with an icon; `compact` (32 desktop, 44 touch, 14px text) in toolbars, headers, settings rows and tour tips. No size given = 32 high, for a control that sets its own size. All corners are 10 and all buttons move by `answers-depth`.
- Icon first, then the word. The icon takes its size from the button.
- Busy: same size and place, `aria-disabled`, the word says what goes on ("Sender…").
- Disabled is 50%. Use `aria-disabled` (the handler checks it) when focus must stay.
- Pressed is *one* darkening. On touch, `app.css` lays 8% ink on anything pressed that has no pressed step of its own (no `active:bg-…`, no `row-answers`); `data-no-press` opts out. The 1px nudge is the mouse's only.

### Field: `SearchField` in `components/search-field.tsx`; `TextField` in `components/text-field.tsx` for forms

48 high, `rounded-field`, 16px text, no border or shadow. `bg-wash` → hover `bg-wash-current` → focus: the 2px inner edge in `--ring`, filled with the surface *around* it (`bg-raised` on a page; transparent on a card or in a dialog). A field that has focus from the start shows the edge too. Search: 20px icon left; a clear button only when filled; Escape clears; 352 wide on desktop (`w-[22rem]`), full width on phone.

Every other text field looks the same, 14 inside padding: `ui/input.tsx` is the bare field (transparent with focus; add `focus-visible:bg-raised` on a page), `TextField` has the label and the error. Label above in 14/600, 8 between; error below in 14px red, 8 between, `role="alert"` and tied with `aria-describedby`; the field itself doesn't turn red. A code from an e-mail is an ordinary field with `tabular-nums`: not mono, not spaced out.

**A form on a page:** title and one line of text stand on the page; under them (28) one card, padding 20, with the fields and one full-width `paper touch` button. The same on phone and desktop. "Use another e-mail" is the back link, not a second button.


### Rows

| | One-line (`components/index-row.tsx`) | Multi-line (`notes/note-row.tsx`) | Status (`components/status-row.tsx`) |
|---|---|---|---|
| Holds | name, count in words, 16px chevron | title, preview, chips, date | 20px accent icon, text, detail, `soft` button |
| Between rows | 2 | 9 with hairline (`row-hairline` on the `<li>`) | the same |

- Hover `bg-wash`. Pressed `bg-wash-press`, muted turns full ink. Current `bg-wash-current`, full ink, `aria-current`, no hover. Focus: 2px ring *inside* the row. `row-answers` is hover, pressed and focus in one; put it on the link or button, or on the row that a link covers.
- The title's link covers the whole row (`after:absolute after:inset-0`). Other buttons are siblings above it (`relative z-10`), never inside.
- A chevron only where the row opens another page.

### Chips: `Chip` and `SplitChip` in `components/chip.tsx`

- **Topic:** 48 high, `rounded-full`, `px-4.5`, 16px. **Verse:** 32 high, `rounded-chip`, `px-2.5`, 14px, touch area by `after:-inset-y-2`.
- A verse chip that can't be pressed on its own (the reader's Notes panel, where a tap opens the note) is 24 high and doesn't answer.
- Both step fill → press → down. A chip with a cross is two halves, each with its own fill.
- **Blue** (`--link-wash`, `--note-ink-text`) is the note's ink: a link inside a note or a mark in the Bible text. Verse buttons in lists stay neutral.

### Headings: `PageTitle` and `BackLink` in `components/page-header.tsx`, `TitledGroup` in `components/titled-group.tsx`

The back link is named by where it goes ("‹ Noter"), never "Back". Pressed, it turns full ink. `onBack` instead of `to` makes it a step back within the page ("Use a different email"): it wraps and is never cut. A list without a visible heading gets an `sr-only` one.

### Text links

In running text: the text's own colour, `underline underline-offset-4`. A quiet link alone on a page ("Recently deleted"): the same, muted, 48 high, full ink on hover. A row of small links at the foot of a page (language, privacy): 14 muted, no underline, 48 high, on the edge line (`foot-link`). Never gold or blue (blue is for Bible references).

### Lead card

At most one per screen, for the job the screen exists for.
- **Desktop, `PaperBand`:** `bg-door shadow-rest rounded-card`, at least 216 high, left inset 40 (24 when narrow), serif title 24, two `xl` buttons: "Write a note" filled and first, "Scan paper note" `raised` and second (owner, 2026-12-27: writing is what people mostly come for). With a file over it: `bg-over shadow-lift ring-2 ring-paper-accent`. Never dashed.
- **Phone, `PaperSlab`:** only with no notes yet, under the filled "Write a note"; the card *is* the button: `raised`, `rounded-card`, at least 136 high (180 on a wide touch screen), padding 20, icon 28, words in sans 20/600 and 16.

### Clipping: `reader/clipping-view.tsx`

An annotation or a highlight in a note, torn out of the Bible page (owner's pick, 2026-12-26). The only thing in the app that looks like a scrap of paper; don't use the tear for anything else.

- Paper `--strip-paper`, a hairline `--strip-edge`, and the torn edges in `--strip-tear`. In the dark the paper is lighter than a card or a sheet and the tear lighter still, or it sinks into the page. `--strip-shade` falls from the paper's own shape, never from a box.
- Torn above and below, cut at the sides, a few px askew. The same tear each time for the same clipping.
- The verse in full strength at the note's size, line-height 1.7. The words around it in `--strip-around`: they are only there to show that it was torn out, so they may be faint. The pen is `scribble.ts` in `--note-ink`, the annotation italic in `--note-ink-text`, where it is from `text-meta` muted.
- Highlighted words: `--hl-*`, the wash as in the Bible (`highlight-marks`): the line's full height plus 1.5 above and below, corners 3, behind the text and the pen. In print the light paper's values, or the dark looks' vanish on white (`contrast.test.ts` keeps them the same).
- Nothing written: no gap for it, where it is from comes 8 under the verse (12 under words).
- Padding 22/20, at most 34rem wide. It answers the pointer with a little tint, not by lifting: it lies on the page.
- No room for the verse yet (no network): the paper keeps its size with one quiet line. In print: black on white, no shadow.

### Floating rows on a phone (below 640): `tabs/`, `reader/phone-top.tsx`

Spec with every measure: `docs/phone-tabs-spec.md`. From 640 up none of this exists.
- **Bottom row** (`TabBar`, once in `root.tsx`): a 60 high capsule with Read, Notes, Settings and a round Search beside it, 8 between, 16 from the sides, never under 24 from the bottom. `--glass` + `--glass-edge` (frosted: 42% light, 48% dark, 14 blur; solid for reduced transparency. Never put `backdrop-filter` inside `not all and (prefers-reduced-transparency…)`: iPhone Safari drops it), `shadow-float`. The tab you are on is a tinted piece with a *filled* icon in the accent and its word; the others are line icons, muted, with a spoken name. It never hides on scroll. It is away only under an open note, in photo and paper views, with the keyboard up, and on sign-in and public pages.
- **Top of a page:** capsules 44 high, 8 under the status bar, `--glass`, `shadow-control`; quieter than the bottom row. Read has the place, the translation and "…" (This chapter); an open note "‹ Notes" and "…".
- **Text fades out behind both rows** into the page's colour (`tab-fade`, `reader-status`): from 24 over the bottom row, from 16 under the top one. A page's first and last lines lie outside the fade.
- **Room for them:** `--bar-top` and `--bar-bottom` (0 where there is no row). A page ends 24 above the bottom row (`tab-page`), and scroll padding, verse jumps and handles count from them.
- **Swipe back** from the left edge, iPhone app only (`lib/swipe-back.ts`): it presses the page's own back control, so every page opened from a list has one: `BackLink`, `PanelHeader back`, or `data-swipe-back` + `useSwipeBack()`. The page before lies underneath, a quarter to the left and in shade. Not for steps in a form.
- **At most one more floating thing:** the message line (8 above the row, `bg-raised shadow-rest rounded-field`), "New note" (48 high, 12 above it, steps aside for a message), or the strip for selected words.
- **Writing tools:** the same capsule, 56 high, 8 above the keyboard, only while writing, in a row of its own.
- Layers: rows 29–30; tour, drawers and dialogs cover them.

**The end of a chapter that scrolls** (`ChapterEnd`): the filled "Next: John 4" with the chapter before it as a `soft` button at its left, both at least 56; at large text Next stands first, the other under it. Opening and failing are said in the button.

### Bottom bar: `DoorBar`

From 640 to 767 wide, when the main buttons have scrolled away (on a phone "New note" floats instead). `bg-page shadow-dock`, 4 + 56 + `--corner-bottom`, equal `touch` buttons, `inert` while hidden. Give the list the same room at its end.

### Empty, loading, error, deleted

- **Empty:** one serif sentence. No card, icon or picture. First use only: a heading, a line and the lead card.
- **Loading:** a skeleton with the shape and *surface* of what comes: `CardSkeleton` (`of` names or notes) for a card, `ListSkeleton` for a flat panel. It stands still under reduced motion.
- **A part didn't load:** the same kind of sentence with a `raised touch` Retry, `role="alert"`. Not red, no box.
- **A whole page is an error** (not found, crash): a short page. `h1` 32, one serif sentence, then `paper xl` for the best way on and `raised xl` for the other. No card, no picture.
- **Too many from one network** (429 on the session, `lib/session.ts`): someone signed in here keeps reading and sees nothing. Only someone we can't know yet gets the short page "Busy right now", which opens by itself. Never to sign-in, never signed out.
- **Several things failed at once** (unreadable paper pages): only the first has a filled button.
- **Deleted:** `UndoInPlace` in the row's place (a chapter's topic uses the page's notice line). Never a toast (`lib/no-toasts.test.ts`).

## 7. Icons, drawing, motion

- **Icons:** Lucide, stroke 1.75 (set globally), `currentColor`. 16 in details, chevrons and compact controls; 20 in fields and `touch`; 22 in `xl`; 28 in the big slab. No tiles, colours or emoji. One meaning each: `Camera` photograph, `PenLine` write, `FileText` from paper, `X` clear or close. Beside a word they are `aria-hidden`; alone only when universal, with a label. Not one in front of every row.
- **The drawing** (`PaperDrawing`): two sheets, one ink stroke, cut off by its card. Only where paper or a photo goes in, once per page. Not a decoration. Nothing else is illustrated.
- **Motion:**

| What | Use |
|---|---|
| Row, chip, link | `answers`: colour, 120ms |
| Button, lead card | `answers-depth`: colour 120ms, shadow and place 180ms `--ease-settle` |
| Drawing | 220ms; the top sheet rises 6px on hover |
| Bottom bar | 200ms |
| A page opened from another (phone) | slides in over it from the right, 320ms; that one moves a quarter to the left and dims. Its back control plays it backwards, the iPhone app's swipe follows the finger |
| Phone tabs | the tinted piece glides 280ms, icons move over, the word fades in; transforms only (`tabs/tab-slide.ts`) |
| Menus, dialogs | fade, slight scale, 100ms (as now) |
| Drawers | as now; tuned for phones, don't touch |

Motion answers a person or shows work going on. No entrance effects on lists, no bounce, no hover scaling. Under reduced motion colour may fade; nothing moves.

## 8. Words

Everyday words, short, calm. Sentence case. Buttons start with a verb. No exclamation marks, no jargon, no "AI". Danish is written as Danish, not translated. Every string in both languages, with `_one`/`_other`.

| Do | Don't |
|---|---|
| "Slip billede af din note her" / "Drop note image here" | "Lay your page here" (owner: "so weird") |
| "Vælg billede" / "Choose a photo" | "Upload file" |
| "Ingen noter til Joel endnu." / "No notes on Joel yet." | "No data" |
| "Det gik ikke lige nu. Billederne er her stadig." | "Der opstod en uventet fejl." |
| "Slet billedet?" → "Slet" / "Behold" | "Er du sikker?" → "OK" / "Annuller" |

- Errors: what happened, what is safe, what to do.
- Counts are words: "5 noter", never a badge.
- Quotes »…« in Danish, “…” in English. References "3 Mos 14,3" and "John 3:16".

## 9. Accessibility

- In all four looks: text at least 4.5:1; focus rings and marks that carry a state (switch, checkbox, check) at least 3:1. Hairlines and field fills are quieter than that on purpose: the label and the words carry the meaning.
- `lib/contrast.test.ts` works the ratios out from `app.css` for muted text, red and the main button at rest, hovered and pressed (4.5:1), the switch (on and off), the tick and the focus ring (3:1), in all four looks and for a look shown inside another page. A new surface goes on its list.
- In dark, muted *text* on `bg-button` is too weak once tinted: button labels are full ink, only the icon is muted.
- Focus: `focusRing` from `lib/utils.ts` (2px, full `--ring`), inset on rows. Never `outline-none` alone, never the accent.
- Never colour alone. Result counts are `aria-live="polite"`.
- One `h1`; focus goes to the title when the page changes under a link (`data-list-title`).

## 10. The four looks

Two styles times light and dark: **Paper** (default) and **Clean** (`.style-clean`), each with `.dark`.

| | Paper light | Paper dark | Clean light | Clean dark |
|---|---|---|---|---|
| Feels like | cream paper | the same desk by lamplight | a white sheet on light grey | near black |
| Content type | Literata | Literata | Geist | Geist |
| Accent | dark gold #845b00 | pale gold #e5c379 | black #18181b | near white #e4e4e7 |
| Depth from | shadow | tone, plus a faint top light | shadow | tone, plus a faint top light |

- If a screen needs a rule for one look, the token is wrong. Fix the token.
- Tokens must keep working on a part of a page (`.style-paper`, `.force-light`): the style chooser and the landing page show several looks at once.
- Look at all four. Paper light flatters; Clean light shows missing depth; Paper dark shows weak text.

## 11. Rules for what the Notes pages don't have

Decided from an audit of every screen, and built. Where the building taught us something, the rule says so.

![Mock-ups: settings, sign-in, a menu, a dialog](design/mock-floats.jpg)

(Static mock-ups made from these rules, not the app.)

`shadow-float`, light: `inset 0 1px 0 transparent, 0 0 0 1px var(--hair), 0 2px 4px oklch(var(--shade) / 6%), 0 8px 20px -4px oklch(var(--shade) / 10%), 0 24px 56px -12px oklch(var(--shade) / 18%)`. Dark: highlight `rgb(255 255 255 / 5%)`, the same ring, then black at 35, 40 and 60%.

Build with two utilities in `app.css`: `surface-float` (fill, text, edge, shadow, `rounded-card`; a real border in forced colours) for the panel, `menu-row` for each row. `ui/{popover,dropdown-menu,dialog,alert-dialog,drawer,tooltip}.tsx` use them already; a float written by hand uses them too, never `bg-popover`.

**Menu, select.** `surface-float rounded-field`, 6 padding, at least 208 wide, 4 from its button; the button stays `bg-wash-current` while it is open.
- Rows: 36 with 14px text on desktop, 48 with 16px on touch (44 where the menu may fill only half the screen). Side padding 10 (12 on touch), icon 16 (20) muted, 10 to the text, `rounded-chip`.
- Hover *and* keyboard highlight: `bg-wash`; text is full ink, a deletion stays red.
- An icon on every row or on none. Groups 8 apart. One hairline at most, with 4 above and below, before a deletion. The deletion is last. (The menu for new words has nothing to delete: there the hairline stands before what is used less, the pen marks and New note.)
- A menu about words in the text never covers them: it opens below, or above when there is no room (`menuTop` in `reader/ink-geometry.ts`).
- Shortcuts: plain muted text at the end.

**Dialog.** `surface-float`, `26rem` wide with at least 16 to the screen's edge, padding 24 (20 on phone), as tall as its content; when that is more than the screen (large text) all of it scrolls inside. `variant="frame"` gives the surface alone, for a dialog with its own edges and scroller (search, compare, photo).
- Serif title 24, left; 4; text 16 muted; 24; buttons.
- Buttons `touch`: one `paper` (or `destructive`), and `ghost` for the way out. Desktop: at the right, the main one last. Phone: full width, stacked, the main one on top. Where the keyboard is always up (a note in the margin) two halves of one line instead. No footer band or line.
- A question ("Delete?") has no ×: "Keep" is the way out, `soft`, so it reads as a button beside the red one. Every other dialog has one at the top right (36, 48 on touch, icon 20); "Cancel" only beside "Save". It stands still while the text scrolls under it.
- A notice inside a dialog is `bg-button shadow-rest`: `bg-raised` is darker than a dialog in dark.
- **A dialog opened from a panel or drawer opens after that has closed**, or the closing panel takes the focus. Focus goes back to the button that opened the panel.
- Backdrop: black at 20% light, 40% dark, no blur, the same for dialogs and drawers.

**Drawer (phone).** As a dialog but `shadow-dock`, padding 20; its colour runs on below the screen's edge by itself, `rounded-card` on top and `--corner-bottom` below. Handle 40×4 in `bg-wash-down`, title left, × right (`PanelHeader`, or `showCloseButton` on `DrawerContent`). No × where the drawer has "Cancel", or is a menu. The verse card and full-screen steps (search, paper, photo) have the word "Luk" / "Annullér" instead: older readers didn't see a lone ×. A drawer of cards ends with `sheet-end`, so the last card isn't cut by an empty strip. Second choices in it are `soft`, not `raised`. Its movement, snap points and the half-screen limit don't change.

**Settings and More** (from 640 wide; on a phone Settings is a page of its own, and This chapter is a drawer in this same look) are the one float that is a small page: `bg-page shadow-float` with a card per group on it, on phone *and* desktop. (Flat groups on `bg-float` were tried: they looked empty and flat beside Notes. In dark its edge comes from the ring and the cards.) On desktop: `26rem` wide, padding 20, `rounded-card`, 8 under the header, 16 from the screen's right edge and bottom, never flipped, scrolling inside; × 36. The header gets its hairline once scrolled. `edge-above` and `edge-below` do that for anything over or under a scroller.

**Toolbar.** Floating (reader tools): one `tool-strip` (`bg-raised shadow-control`, corner = the button's + 5) of `tool-button`s, 36 targets, no lines between tools, 8 more space between groups. The chosen tool is a tint; the chosen colour a tint and a tick on the colour. The pen's styles are 28 high, or they would cover the first line. The colour key is `key-row`s on the same strip. In the page (editor): no surface, 32 targets with 18 icons on desktop, a hairline only when text scrolls under it. On a phone the dock is 48, on washes, with `shadow-dock`, and its tools are full ink: grey there means "can't be used now".

**"This one."** One look for tool on, current chapter, chosen row, open item: `bg-wash-current` and full ink. In a list of choices also a check at the end. Never an underline, outline or solid accent.

**Choice cards** (style, big either/or): `shadow-rest`; chosen gets a 2px accent ring and a check. **Choice grids** (chapters): no box per cell, 48 cells (40 with a mouse), hover `bg-wash`, chosen as above. The pick itself is `pick-answers`; in the book picker `place-chapters`.

**Pickers.** Books stand in level columns (`place-columns`, `place-row`): 32 high with a mouse so nearly all 66 show at once, 48 on touch, one column on a phone at 200%. Testaments are serif headings, groups 14/600 labels; no label is sticky. The book or translation you are in is `bg-wash-current` with *all* its text in full ink.

**Search.** A group is its name and its rows, 24 between groups, no icons, counts or lines (`palette-list`, `palette-row`). On a phone each group lies on a card (`palette-cards`), as on the Notes home. The row Enter takes is `bg-wash-current`.

**Tours.** The hole has its target's corners and stands 4 outside it (round bare words: 8 at the sides, 0 above and below, corner 18). The tip is a float; Next is `soft compact`.

**Segmented control** (`components/segmented.tsx`). Track `bg-track rounded-control`, 3 padding. Parts 30 high on desktop, 44 on touch (56 at large text), 14px text, corner 7; the chosen one `bg-button shadow-control`, full ink, medium; the others muted. If it doesn't fit beside its label it goes under it, full width, in equal parts (the label beside it has `grow-[999]`). At large text five parts stand three and two, in equal columns, never one alone. Icons go when the `@container` is under 16rem.

**Switch.** One look, `switch-look` in `app.css`: `ui/switch.tsx`, or a bare mark in a row that is itself the toggle button. 36×20, growing with the text to 54×30, thumb `bg-background` with a small shadow, on = `bg-primary`, off = `--switch-off`, a grey just dark enough to see (3:1) and clearly weaker than on. The switch alone shows the state; the row isn't tinted too.

**Checkbox.** 18, corner 6, edge in muted ink; ticked = `bg-primary`. Its words are its label and tick it too. Switch and checkbox show focus as an outline 2 away from them, because on Paper the ring has the colour of "on".

**Keys.** Plain muted text at the end of a row, in the sans. Only in the list of shortcuts, where the keys are the content, each has a `bg-wash-fill rounded-chip`; never a line round it.

**Settings row.** At least 56 high, label 16 regular, hint 14 muted under it, control at the right (a button is `soft compact`); 2 between rows, no hairlines. One card per group, a 14/600 label above, 32 between groups. A row that opens something has a chevron; one that leaves the app has `ExternalLink`, 16. "Delete account" is a red row on a last card of its own, without a label. Questions that open (FAQ) are the same row with a turning chevron; the answer opens inside the card. Built: `panel-row` on a `Card`.

**Row actions.** With a mouse they appear on hover *and* on keyboard focus, muted. On touch, and in a very narrow pane, one 48 "…" per row. Never in the accent colour. (Built on the verses under a note, `reader/references-overview.tsx`; there they take the translation's place.)

**Notice line, "delete this?" strip.** (`InlineNotice`, 48 high; the delete question is `reader/delete-confirm.tsx`.) `bg-raised shadow-rest rounded-field`, one line, one action. Between the header and the first card, so the title stands still, and `sticky top-2`; text on the text line (20), × at the right end. On a phone every "page" message is the one line over the tabs (`tabs/tab-message.tsx`).

**Tooltip.** Stays dark (`bg-foreground`), `rounded-chip`, 12px, keys as plain text.

**Reader chrome.** Scripture is the page: never a card, shadow or tint behind it. Controls rise around it; on a phone they float over it. From 640 wide: header on `bg-page` with one hairline, `compact` buttons, no gradient. Side panels: `bg-pane`, flat lists, header line only when scrolled. The search in the header is a field without a border (`nav-search`). A verse a note cites has a small page icon after its number (`note-marker`, the note's ink, with a count from two): every verse of a range, the whole chapter at the chapter number only; no title, no bracket, the same on phone and desktop. One note opens, several are listed at the icon. Number, icon and first word never part at a line's end. Sizes that set the page breaks (header, tool strip, chapter strip, foot, note icon) stay to the pixel.

**What you wrote on a passage** (`/notes?book=ROM&chapter=8&verse=28`; without `verse` the chapter; `notes/passage-page.tsx`). For someone who reads a printed Bible: type "rom 8 28", Go, there it is. The verses in the reading face with their rights line (over three are folded), "Notes on this verse", the button "Write a note on Romans 8:28", "Notes on the rest of Romans 8", then "Annotations · 2" in a group of their own, open, this verse's first, then "Highlights · 3" closed, and "Read Romans 8". Notes and annotations never share a list. The button makes a note that begins with the place as a chip, the caret on the line below. On Notes the search stands first, "Choose book and chapter" quietly under it, then the two ways in, then the list. A place the typed words name is one row on its own card over the other hits, with its count of notes ("no notes" for none); Go opens it.

**Notes holds notes** (owner, 2026-12-26). An annotation is no note: it is found in the text and by the main search. All notes, the books and topics with their counts, the search on Notes and the reader's Notes panel have notes only. A passage's page shows both, apart. The English word is "annotation", never "margin note"; the action is "Write in margin".

**Annotations not saved yet.** Kept on the device (`lib/margin-drafts.ts`), sent again when the connection is back or the app opens. They are seen where annotations are: at their verse in the text, and on the passage's page with "Not saved yet". Nothing about them on the Notes page. What is still being typed is kept too: a reload, or a page lost without a network, saves it like any other.

**An annotation in a list** (`notes/margin-row.tsx`, a passage's page only): its own text, Literata italic in the pen's ink, up to three lines; under it date, verse, and the translation if another. No title, no preview, no verse button: the whole row opens it (`notes/margin-item.tsx`): the margin sheet on a phone, the editor in the row on a desktop, where the verse is a link to the Bible. The list keeps its order while you are on the page. Its editor, here and in the reader: a click beside it saves; only Cancel and Esc throw away.

**The open note.** One 42rem column for title, tools, text, verses and topics; only an open photo widens it. `--note-edge` is what stands on both sides of it. A flat sheet on `bg-background` that scrolls as one page, title included. The note is first class, its verses second (owner, 2026-12-26): under the text, 40 below its last line, stands one quiet line, "Verses in this note · 4" with an arrow, closed, and "Insert verse" at its right; no card, no heading. With no verses only "Insert verse". Open, the verses are read whole, without a surface of their own; over 10 rows it shows 8 and "Show all 12". It starts open only when a verse is attached to the note but not in its text; that row has "Put in the text". Topic chips follow only when the note has topics, with "+ Add topic" last. The rest is in ⋯: Scan paper note, Add a topic, "Put under a book…" (or "Under Romans · Change"), Open in Notes, Delete. A note never asks which book it is about. A tap in the empty page puts the caret at the end of the text. What stays put: the tools (desktop: they stick under the header; phone: on the keyboard), an open question, notices. Questions about the note (delete, checks, notices) are raised cards in that column. In a check the likely answer is the filled button. The link form is our own (`reader/link-dialog.tsx`), a float at the words.

**Bible words in a note, by weight** (owner, 2026-12-27). A reference is a chip (`--link-wash`, sans). The writer's own words linked to a verse keep their letters: the note's ink and an underline, no fill. A verse whose text is shown is a quotation (`.verse-shown`): a 2px line in the note's ink, the text a step quieter than the writer's, its reference under it; no paper, no box, no shadow. Only an annotation or a highlight is a torn strip.

**Something elsewhere at work for the open note** (the phone scanning for it) is one row that floats at the foot of the note, 16 from the edge: `.note-strip note-pill`, a raised bar with `shadow-float`, as wide as its words, one icon, `soft` and `ghost` `touch` buttons, no spinner. It never takes the caret or moves a line, and the page gets the same room at its end. One per note; a second message replaces the first.

**A photo** lies on `bg-pane` with 16 around it (24 beside a note on desktop), `rounded-chip shadow-rest`. One to be judged before it is read lies on `bg-track`, in the dialog.

**Public pages.** Same surfaces. Sections 96 apart (64 on phone), `max-w-[64rem]`, hero 44, section titles 32. No full-width bands, no rules. What is said (hero, the verse, the closing) is centred; what is shown (a section of cards or points) has its title on the edge line, like every page. Pictures of the app are built from its own tokens and parts (`tool-strip`, `surface-card`), so they change with it; the text in them is WEB. Points with an icon stand on the page; promises and FAQ are one card each.

## 12. Do and don't

| Do | Don't |
|---|---|
| `bg-raised shadow-rest` | `border bg-card shadow-md` |
| `bg-wash` on hover | `bg-muted`, `bg-accent` |
| one card around a list | a card or a box per row or cell |
| 32 of space between groups | a line between groups |
| `soft` inside a card | `raised` on a card (only the lead card has one) |
| one `variant="paper"` | two filled buttons |
| "26 noter" in muted 14 | a red or gold badge |
| 14/600 sentence-case label | CAPITALS |
| `@min-[60rem]` | `lg:` |
| `min-h-[48px]` | `h-12` on something with words |
| `answers`, `answers-depth` | `transition-all` |
| `ScrollArea` | `overflow-auto` |

## 13. How to rework a screen

1. **Look.** Open the pictures above. Take "before" shots of your screen: phone first, then desktop, in all four looks.
2. **Name its job.** One sentence. That gives the `h1` and the one `paper` button.
3. **List what is on it** and what each thing is: page, group, row, chip, control, float. Anything without a name here probably shouldn't be there. Don't remove functions; ask.
4. **Take away** borders, rules, bands, capitals, badges and coloured text.
5. **Lay the surfaces:** page or sheet, then one card per group.
6. **Place everything on the two lines** and the spacing scale.
7. **Set the type** by role.
8. **Swap in the shared components.** Missing one? Build it once in `components/`, not inside your screen.
9. **Go through the states:** hover, press, focus, current, disabled, empty, loading, error, long names, one item, a hundred.
10. **Check** 390 and 320 wide, 1024, 1440; 200% text; four looks; keyboard only; reduced motion; high contrast; Danish and English.
11. **Compare** "after" with the reference side by side, and use the checklist.
12. **Run** `pnpm test`, `pnpm typecheck`, `pnpm lint`; then `pnpm build && pnpm bundle:check` (the reader's first load has a size limit, and class strings count).

## 14. Judge a screenshot

Yes to all twelve, or it isn't done.

1. Half-closed eyes: do you see two or three clear levels of surface? (A page that is only a sentence and buttons has none.)
2. Is there exactly one filled button (or none), not counting the page behind a dialog?
3. Is the title clearly the largest text, and the only one of its size?
4. Do title, cards and fields share a left line, and all text in cards another (lead card aside)?
5. Are groups held apart by space, with no line you could remove?
6. Is every raised thing lighter than what it lies on, also in dark? (Settings lies on `bg-page`: look at its cards.)
7. Is there no bare outline, dashed line, grey band or box in a box?
8. Is content in serif, and are controls in sans?
9. Is the accent only on the button and small signs of status (and the logo)?
10. Can a thumb hit everything, with 48 for the main things?
11. Does it hold at 200% text and with the longest Danish names?
12. Put it beside the Notes home: does it look like the same app, made by the same hand?
