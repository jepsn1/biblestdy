# biblestdy design manifest

biblestdy looks like good paper on a tidy desk. The page is a calm, warm cream. What belongs together lies on slightly lighter sheets with rounded corners, a hair-thin edge and a soft shadow, so you can see that they lie *on* something. The names of books and notes are set in a book typeface; buttons and small facts are in a plain, modern one. There is one strong colour, and it marks the one thing you most likely came to do. Everything you can press answers softly when you point at it. From Notion we take the finish: quiet surfaces, faint grey-brown tints instead of boxes, few lines, small tidy icons, space doing the work of dividers. We are deliberately not Notion in five ways: warm paper instead of white, a book typeface for content, lists on raised cards instead of a flat page, bigger things to press, and buttons with words on them.

**Read this before any UI change.** The plan for the screens that don't look like this yet is `docs/design-rollout.md`.

**The reference** is the live Notes home, a book's page, a topic's page and the search on `/notes`. The open note and the reader's notes panel got only part of the look: don't copy from them.

| | |
|---|---|
| ![Notes home](design/home-desktop.jpg) | ![A book's page](design/book-desktop.jpg) |
| ![Search](design/search-desktop.jpg) | ![Dark](design/home-desktop-dark.jpg) |
| ![Clean look](design/home-desktop-clean.jpg) | ![Phone](design/home-phone.jpg) ![Book, phone](design/book-phone.jpg) ![Clean dark, phone](design/home-phone-clean-dark.jpg) |

(The drop card now says "Slip billede af din note her" / "Drop note image here"; in the pictures it has older words. For words, `locales/*.ts` is right.)

**How to read the rules.** Values are px at 100% text size. Paths are under `apps/web/app/`. "Notion" means general knowledge of Notion, not something measured. **[NEW]** = decided here but not in the code yet; `design-rollout.md` says which package adds it. Don't use a [NEW] name before it exists.

## 1. Principles

1. **Depth, never outlines.** A thing stands out by being lighter than what it lies on, with a hairline edge and a soft shadow. Never by a border alone.
2. **One main action.** One filled button in view. Everything else is quieter.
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
| `bg-door` | the one card a screen points you to | #fef9ed | #fffaf9 | #241e15 | #211b1a |
| `bg-over` | that card with a file held over it | #fbf2db | #fff3ef | #322817 | #33221d |
| `bg-button` | the `raised` button | as raised | as raised | #2e2922 | #27272b |
| `bg-float` [NEW] | menu, popover, dialog, drawer | as raised | as raised | `oklch(0.25 0.013 78)` | `oklch(0.245 0.006 286)` |

- Higher is lighter, in dark too. A dialog darker than the cards behind it is wrong.
- The pane is darker than the page in light, lighter in dark. Use the token, never "one step darker".
- `bg-card`, `bg-popover`, `bg-muted`, `bg-accent`, `bg-secondary` are the older palette. In light, `card` is *darker* than the page. Don't use them on reworked screens. (`bg-accent` is an old grey, not the accent colour.)

### Edge and shadow (one token does both)

| Class | Only for |
|---|---|
| `shadow-rest` | cards |
| `shadow-control` | `raised` button at rest; a toolbar that floats |
| `shadow-lift` | `raised` button hovered; the door card with a file over it |
| `shadow-press` | a button held down |
| `shadow-dock` | a bar fixed to the bottom |
| `shadow-accent` | the filled button |
| `shadow-float` [NEW] | menu, popover, dialog, drawer |

- Each has its 1px ring (`--hair`) built in. Never add `border` or `ring-1` to it. Never use Tailwind's `shadow-sm/md/lg`.
- Cards never lift on hover; their rows tint.
- `shadow-accent-lift` exists but is unused. The filled button darkens on hover, it doesn't lift.
- High contrast mode removes shadows, so anything with one also carries `forced-colors:border`.

**The card recipe:** `rounded-card bg-raised shadow-rest forced-colors:border` = `CARD.always` in `notes/note-rows.tsx`.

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
| `rounded-chip` | 6 | verse chip, menu row, key hint |
| `rounded-control` | 10 | button, row in a card |
| `rounded-field` | 12 | text field, menu |
| `rounded-card` | 16 | card, popover panel, dialog, top of a drawer |
| `rounded-full` | – | topic chips, avatars, switches |

Nested corners follow each other: menu 12 with 6 padding gives rows 6; card 16 with 8 padding gives rows about 10.

### The accent

`paper-accent`: gold on Paper, brick red on Clean, light versions in dark. It is used for the filled button, small status icons, the drop ring and the ink in the drawing. Never for headings, counts, links, chevrons or "you are here". Don't use `bg-primary` for the main button: on Clean it is near black. (The variant is called `paper`. Don't rename it `accent`: that name is taken by the old grey.)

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
| Label over a column, a settings group, a menu group | `text-control font-semibold` | 14/20 | muted |
| Preview | `font-serif text-phone` | 16/24 | muted |
| Empty or error sentence | `font-serif text-reading` | 18/28 | muted |
| Long text about the app (privacy, terms) | `text-phone` | 16/24 | foreground |
| Count under a title, helper line, back link, field text | `text-phone` (back link `font-medium`) | 16/24 | muted; typed text foreground |
| Row detail: date, count | `text-control` | 14/20 | muted |
| Page button / smaller button | `size="xl"` / `size="touch"` | 18/28, 16/24, medium | by variant |
| Topic chip / verse chip | `text-phone` / `text-control`, `font-medium` | 16/24, 14/20 | foreground |

- Sizes come only from the tokens; lint rejects anything else. `text-phone` is 16px everywhere, not only on phones. `text-list` (13) and `text-meta` (12) are for dense chrome and licence lines, not for pages.
- Weights: 400 to read, 500 for names and buttons, 600 only beside weaker text. No 700. No `tracking-*` or `leading-*`.
- Muted is `text-muted-foreground`. Never fade text with opacity (lint).
- No capitals. The `eyebrow` utility is retired: use the 14/600 label.
- Counts and dates: `tabular-nums`.

### What the eye meets

1. **Where am I**: one `h1`, the largest text on the page. (On a phone's Notes home the filled slab outweighs it. That is for a section's main job only.)
2. **What can I do**: one filled button.
3. **What is here**: names in full ink, all around them muted.

Rank by size, *or* by weight plus colour. Never by a rule, capitals or the accent.

### Length

- Previews `line-clamp-2`, at most `max-w-[40rem]`. (Notes has `68ch`, which is the same on Paper but about 100 characters wide on Clean: `40rem` wins.)
- Text to be read: `max-w-[36rem] text-pretty`; long documents `max-w-[40rem]`. Short headings `text-balance`.
- Row titles `line-clamp-2 break-words hyphens-auto`. Page titles, buttons and chips wrap and are never cut. `truncate` only on back links.
- Details are joined with " · ". Dates and counts never break.
- At most three chips in a row, then "+2".

## 4. White space and sizing

| px | Between |
|---|---|
| 2 | one-line rows |
| 4 | a title and what explains it |
| 8 | card edge and rows; chips |
| 10 | a heading and its card |
| 12 | row edge and text; button and button; search and its list |
| 24 | text and buttons on a lead card; dialog padding |
| 28 | page blocks (header, lead card, list) |
| 32 | groups; columns |
| 40 | desktop page margin |
| 64 | the end of a desktop page |

Off the scale only: 6 inside a small component, 9 between multi-line rows (room for the hairline).

**Two vertical lines hold every page together:**
1. **Edge line**: title, cards and fields start at the same x. The back link's box starts 8 to the left (`-ml-2`) so its arrow sits on the line.
2. **Text line**: card edge + 20 (card 8 + row 12). Labels above a card use `px-[20px]`. Dates and chevrons end 20 from the right edge.

The 8 + 12 split lets the hover tint reach past the text, as in Notion. Never `p-5` on a card.

### Heights

| px | What |
|---|---|
| 56 | page buttons (`xl`), one-line rows (`min-h-14`) |
| 48 | `touch` buttons, fields, topic chips, back link, phone menu rows |
| 36 | desktop menu rows, tool buttons |
| 32 | verse chip (touch area 48), `compact` [NEW] desktop button |
| 76 / 64 | smallest note row / status row (real note rows are 104 to 202) |

- New touch targets are 48. 44 is the floor, only where 48 can't fit.
- **Heights are minimums** (`min-h`), so labels can wrap at large text.
- **Side padding in px, not rem** (`px-[12px]`, card `p-[8px]`, page `px-[40px]`): it must not double at 200% text. Where Notes still uses `p-3`, `p-2` or `px-10`, the px values win.

## 5. Layout

- **The document never scrolls.** `h-dvh` shell; scrolling only in `ScrollArea` > `ScrollContent`.
- **Column:** `@container mx-auto flex w-full max-w-[72rem] flex-col gap-7`. List screens keep this frame even with little in it, so the title doesn't jump between pages. Prose: `max-w-[40rem]`. Sign-in: `max-w-[26rem]`.
- **Margins:** phone `px-[min(1.25rem,24px)] pt-2` (20), desktop 40, `pt-4 pb-16`.
- **Edges of the screen:** `--safe-top/left/right`; every bottom edge `--corner-bottom` (it clears the rounded glass), never `--safe-bottom`.
- **Header:** back link, 4, title, 4, count. One tool may stand at the title's right (`flex flex-wrap items-end justify-between gap-x-8 gap-y-4`) and wraps under it when tight.
- **Columns:** container queries, never `lg:`. `@min-[60rem]`: two columns with 32 between, or an 11rem margin holding the group heading beside its card. `@min-[40rem]` on a row: details move up to the title's line. `max-md:` and `useIsMobile` only choose the phone or desktop shell.
- Two columns: `items-start`. A short card ends early.
- **Phone:** main buttons stacked, full width, 12 apart; one card for the whole list; column labels `sr-only`.
- **Beside open content:** 24rem `bg-pane`, padding 20, no cards, rows `-mx-[12px]` so text meets the title's line.
- **200% text:** columns become one, drawings go first, nothing scrolls sideways at 390 wide.

## 6. Components and states

Use these; don't build look-alikes. Always merge classes with `cn()`. (A raw `buttonVariants()` on a link needs `cn()` too, or `border-transparent` wins over the variant.) A new size, shadow or radius token must be added to the lists in `lib/utils.ts`, or `cn()` drops it.

### Buttons: `components/ui/button.tsx`

| Variant | For | Rest → hover → pressed |
|---|---|---|
| `paper` | the main action, one in view | accent → 9% darker → 16% darker, flat |
| `raised` | second action on a page or the door card | `shadow-control` → `shadow-lift` → tinted, flat |
| `soft` | any action inside a card, dialog or pane | 8% → 13% → 18% ink |
| `ghost` | the way out beside another button ("Keep") | nothing → tint |
| `destructive` | the last step of a deletion | solid red |
| `default`, `outline`, `secondary`, `link` | older look | replace when you rework a screen |

- Sizes: `xl` on pages; `touch` in cards, dialogs, forms, panes; `door` for a big choice with an icon; `compact` [NEW] (32 desktop, 44 touch, 14px text) in toolbars, headers and tour tips. `xs` to `lg` and `icon*` are older.
- Icon first, then the word. The icon takes its size from the button.
- Disabled is 50%. Use `aria-disabled` (the handler checks it) when focus must stay.
- Pressed is *one* darkening. On touch, `app.css` already lays 8% ink on anything pressed; don't add a second (`data-no-press` opts out).

### Field: `SearchField` in `notes/list-parts.tsx`

48 high, `rounded-field`, 16px text, no border or shadow. `bg-wash` → hover `bg-wash-current` → focus `bg-raised` with a 2px inner edge in `--ring`. 20px icon left; a clear button only when filled; Escape clears. 352 wide on desktop (`w-[22rem]`), full width on phone. Every text field follows this. The label stands above it in 14/600; an error stands under it in 14px `text-destructive`, tied with `aria-describedby`.

### Rows

| | One-line (`IndexRow`) | Multi-line (`NoteRow`) | Status (`Row` in `pending-row.tsx`) |
|---|---|---|---|
| Holds | name, count in words, 16px chevron | title, preview, chips, date | 20px accent icon, text, detail, `soft` button |
| Between rows | 2 | 9 with hairline | 9 with hairline |

- Hover `bg-wash`. Pressed `bg-wash-press`, muted turns full ink. Current `bg-wash-current`, full ink, `aria-current`, no hover. Focus: 2px ring *inside* the row (`focus-visible:ring-inset`).
- The title's link covers the whole row (`after:absolute after:inset-0`). Other buttons are siblings above it (`relative z-10`), never inside.
- A chevron only where the row opens another page.

### Chips

- **Topic:** 48 high, `rounded-full`, `px-4.5`, 16px. **Verse:** 32 high, `rounded-chip`, `px-2.5`, 14px, touch area by `after:-inset-y-2`.
- Both step fill → press → down.
- **Blue** (`--link-wash`, `--note-ink-text`) is the note's ink: a link inside a note or a mark in the Bible text. Verse buttons in lists stay neutral.

### Headings: `PageTitle`, `NoteGroup`, `BackLink`

The back link is named by where it goes ("‹ Noter"), never "Back". A list without a visible heading gets an `sr-only` one.

### Lead card (`PaperBand`, `PaperSlab`)

At most one per screen, for the job the screen exists for. `bg-door shadow-rest`, at least 216 high, left inset 40 (24 when narrow), title 24, two `xl` buttons. With a file over it: `bg-over shadow-lift ring-2 ring-paper-accent`. Never dashed.

### Bottom bar: `DoorBar`

Phone only, when the main buttons have scrolled away. `bg-page shadow-dock`, 56 + `--corner-bottom`, equal `touch` buttons, `inert` while hidden. Give the list the same room at its end.

### Empty, loading, error, deleted

- **Empty:** one serif sentence. No card, icon or picture. First use only: a heading, a line and the lead card.
- **Loading:** a skeleton with the shape and *surface* of what comes (a card for a card). It stands still under reduced motion.
- **Error:** the same kind of sentence with a `raised touch` Retry, `role="alert"`. Not red, no box.
- **Deleted:** `UndoInPlace` in the row's place. Never a toast (`lib/no-toasts.test.ts`).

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

- Text at least 4.5:1, focus ring and control edges at least 3:1, in all four looks.
- **Trap:** the stronger muted colour is set only under `[data-notes-page]` in `app.css`. Elsewhere muted text falls to 4.17:1 on a chip in Paper dark and 4.48:1 on a hovered row in Clean light. The rollout's first package makes it global; do that before restyling any other page.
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
| Accent | dark gold #845b00 | pale gold #e5c379 | brick red #a83825 | light clay #ef9275 |
| Depth from | shadow | tone, plus a faint top light | shadow | tone, plus a faint top light |

- If a screen needs a rule for one look, the token is wrong. Fix the token.
- Tokens must keep working on a part of a page (`.style-paper`, `.force-light`): the style chooser and the landing page show several looks at once.
- Look at all four. Paper light flatters; Clean light shows missing depth; Paper dark shows weak text.

## 11. Rules for what the Notes pages don't have

Decided from an audit of every screen. Not yet built or seen by the owner: show him the first screen that uses each.

**Menu, popover, select.** `bg-float shadow-float rounded-field`, 6 padding; panel-sized popovers `rounded-card`. Rows: 36 with 14px text on desktop, 48 with 16px on touch (44 where the menu may fill only half the screen), icon 16 or 20 muted, `rounded-chip`. Hover *and* keyboard highlight: `bg-wash`, full ink. Groups 8 apart; one hairline at most, before a deletion. The deletion is last and in red text. Shortcuts: plain muted text at the end.

**Dialog.** `bg-float shadow-float rounded-card`, padding 24 (20 on phone). Serif title 24, left; body 16; 24 to the buttons. Buttons `touch`: one `paper`, the rest `soft` or `ghost`. No footer band or line. × at the top right; "Cancel" only beside "Save". As tall as its content. Backdrop: black at 20% light, 40% dark, no blur, the same for dialogs and drawers.

**Drawer (phone).** As a dialog, with `rounded-card` on top and `--corner-bottom` below. Titles left. If it holds groups of settings it is `bg-page` with cards on it (Settings and More only). Its movement, snap points and the half-screen limit don't change.

**Toolbar.** Floating (reader tools): one `bg-raised shadow-control` strip, 36 targets, `rounded-control`, no lines between tools, 8 more space between groups. In the page (editor): no surface, 32 targets with 18 icons on desktop, a hairline only when text scrolls under it.

**"This one."** One look for tool on, current chapter, chosen row, open item: `bg-wash-current` and full ink. In a list of choices also a check at the end. Never an underline, outline or solid accent.

**Choice cards** (style, big either/or): `shadow-rest`; chosen gets a 2px accent ring and a check. **Choice grids** (chapters): no box per cell, 48 cells (40 with a mouse), hover `bg-wash`, chosen as above.

**Segmented control.** Track `bg-wash-fill rounded-control`, 3 padding; chosen part `bg-button shadow-control`. In dark the chosen part is *lighter* than its track.

**Switch.** One component (`ui/switch.tsx`; `.tgl` goes). 36×20, thumb `bg-background` with a small shadow, on = `bg-primary`, off dark enough to see (3:1). The switch alone shows the state; the row isn't tinted too.

**Settings row.** 56 high, label 16, hint 14 muted under it, control at the right; rows share one card per group with a 14/600 label above. Questions that open (FAQ) are the same row with a turning chevron; the answer opens inside the card.

**Row actions.** With a mouse they appear on hover *and* on keyboard focus, muted. On touch one 48 "…" per row. Never in the accent colour.

**Notice, undo, "delete this?" strip.** `bg-raised shadow-rest rounded-field`, one line, one action.

**Tooltip.** Stays dark (`bg-foreground`), `rounded-chip`, 12px, keys as plain text.

**Reader chrome.** Scripture is the page: never a card, shadow or tint behind it. Controls rise around it. Header on `bg-page` with one hairline, `compact` buttons, no gradient. Side panels: `bg-pane`, flat lists, header line only when scrolled. Sizes that set the page breaks (header, tool strip, chapter strip, foot, note chips) stay to the pixel.

**A photo** lies on `bg-pane` with 16 around it, `rounded-chip shadow-rest`.

**Public pages.** Same surfaces. Sections 96 apart (64 on phone), `max-w-[64rem]`, hero 44, section titles 32. No full-width bands, no rules.

## 12. Do and don't

| Do | Don't |
|---|---|
| `bg-raised shadow-rest` | `border bg-card shadow-md` |
| `bg-wash` on hover | `bg-muted`, `bg-accent` |
| one card around a list | a card or a box per row or cell |
| 32 of space between groups | a line between groups |
| `soft` inside a card | `raised` on a card |
| one `variant="paper"` | two filled buttons, or `variant="default"` |
| "26 noter" in muted 14 | a red or gold badge |
| 14/600 sentence-case label | CAPITALS (`eyebrow`) |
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

1. Half-closed eyes: do you see two or three clear levels of surface?
2. Is there exactly one filled button (or none)?
3. Is the title clearly the largest text, and the only one of its size?
4. Do title, cards and fields share a left line, and all text in cards another?
5. Are groups held apart by space, with no line you could remove?
6. Is every raised thing lighter than what it lies on, also in dark?
7. Is there no bare outline, dashed line, grey band or box in a box?
8. Is content in serif, and are controls in sans?
9. Is the accent only on the button and small signs of status?
10. Can a thumb hit everything, with 48 for the main things?
11. Does it hold at 200% text and with the longest Danish names?
12. Put it beside the Notes home: does it look like the same app, made by the same hand?
