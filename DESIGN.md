# Design

Visual system for TFT Playbook. Audience, purpose and voice are in `PRODUCT.md`.

**Design tokens live in exactly one file: `src/styles/tokens.css`.** Components read tokens and never hard-code colours, fonts or spacing. Shared card parts live in `src/ui/` (`Parts.tsx`, `ui.css`) so the editor reuses them; the public site layout is in `src/site/`.

## Direction

- **Path:** full path, app-screen route (a chart, not a landing page). Decided without asking the user, from `PRODUCT.md`, spec #11 and the flowchart prototype.
- **Idea:** a coach's whiteboard on a game night: a dark board, the four columns of the route laid out left to right, big readable icons.
- **Layout:** copied from the prototype: four columns (`minmax(270px,.8fr) repeat(3,minmax(380px,1fr))`, gap 128px, min-width 1800px; the gap is wide enough to hold a link note) in a sideways-scrolling container. On a phone the chart scrolls sideways.
- **Palette:** near-black blue-grey board, warm off-white ink, one marker-yellow accent for column rules and links. Game colours (cost borders, tier badges) carry meaning and are the only other hues.
- **Type:** system fonts only, so the page loads fast. Display: Bahnschrift / Arial Narrow condensed, bold, uppercase, for the title and column headings. Body: system-ui.
- **Imagery:** none beyond Riot's icons from the Data Dragon CDN (versioned URLs, never copied into the repo). No taste archive photos: they would compete with the game icons.
- **Images generated:** `imagegen-frontend-web` not used.
- **Avoid:** gradients, glow, decorative cards-in-cards, serif, icon fonts, anything that hides the chart (filtering dims, never hides).
- **Voice:** gamer tone per `PRODUCT.md`; the tagline is one short line.

## System

- **Surfaces:** `--bg` board, `--surface` cards, `--surface-raised` icon backing, `--line` borders. Ink `--ink`, secondary `--ink-soft` (4.5:1 or better on `--surface`). Focus ring `--focus`, 3px.
- **Dark only.** One theme; a light theme can wait.
- **Cost border (unit icon, 60px, 2px):** `--cost-1` grey, `--cost-2` green, `--cost-3` blue, `--cost-4` purple, `--cost-5` gold, `--cost-7` orange. Colours are lightened from the prototype so each is 3:1 against `--surface`. The cost is not the only cue: the unit name is shown under the icon on a Full card, and on hover and keyboard focus on a Compact card (and always in Details).
- **Tier badge:** 28px square, letter on a `--tier-*` fill with dark ink (S red-pink, A orange, B yellow, C green). `role="img"` with `aria-label="Tier S"`.
- **Icons:** unit 60px, carry item 40px (from the prototype's final sizes). Unit names sit under the icon at 12px; items sit under their unit and only a Carry's items are shown on a card.
- **Compact / Full cards:** Compact is the default on the site and the editor; a switch in the header (`Compact | Full`, `aria-pressed`, 36px, 44px on touch) changes every card and is remembered in `localStorage` (`tft-playbook-card-view`); if storage is blocked it stays on Compact. Full is the card described here, unchanged. Compact: tier, name and buttons (Details; the editor's Link, Edit, Delete) on one head row; all units in one row of `--icon-unit-compact` (34px) icons with the cost border, Carries first (the file order is only changed for display, `compactUnits` in `src/core/columns.ts`), each Carry's items at `--icon-item-compact` (18px) under it; no printed unit names (the name is the icon's tooltip on hover and focus, and screen-reader text); a starting condition is one slim row with a `--icon-condition-compact` (28px) icon and its name. Padding is `--space-2` / `--space-3`. The condition column narrows to `--col-cond-compact` (270px) so a 9-unit board fits one row at 1920px; bigger boards wrap inside the card. On touch (`pointer: coarse`) unit, item and condition icons and every card button are 44px (`--icon-touch`) and boards wrap. Links, note dots and line clicks are measured from the cards, so they follow the switch.
- **Left the game:** the whole unit, item or condition drops to 60% opacity, icon in greyscale with a dashed border, last known name and icon kept, and a screen-reader "(left the game)". A starting condition also shows "left the game" as text.
- **Links and path:** each link is a 2px `--link` curve from a card's right edge to the next card's left edge, drawn behind the cards. A note shows as an accent dot; its text appears in a bordered label centred in the gutter just left of the target column, so it never covers a card title. Clicking a card (its title is a toggle button, `aria-pressed`) traces the path: path links turn `--accent` and 3px, path cards get an accent border, everything else drops to `--fade` (0.2) opacity. Click again, click empty chart or press Esc to clear. Tokens `--link`, `--link-w`, `--fade`; fades are 150ms and off under reduced motion.
- **Picker and highlight:** one picker above the chart (shared `src/ui/Picker.tsx`, `picker.css`): pill tabs (Items, Emblems, Augments, Hero augments, Artifacts, Units), a 16px search field, 104px-min tiles with a 60px icon, name and "N comps", and a "You have" bar of removable 44px chips. Picked cards get an accent border (several picks: 2px and raised surface for cards reached by more than one) and a "k of n" pill; unmatched cards drop to 0.35 opacity, never hidden, and column order never changes. A traced path focus wins over picks. The Starting condition column lists only picked conditions; unpicked ones on a traced path are dashed cards with "(not picked)" and a Pick button.
- **States:** a card has a Details button (36px, 44px on touch). The scroller is focusable so a keyboard user can scroll sideways. Motion: none in this ticket.
- **Type scale:** 12 / 14 / 16 / 20px, title clamp(28px, 3vw, 40px). Space scale 4 / 8 / 12 / 16 / 24 / 40px.
- **Footer:** Riot's two notices and the wiki credit (CC BY-SA 3.0, with links), at 68ch width.

- **Details sheet:** `--sheet-w` side sheet on the right at desktop, bottom sheet (max 85dvh, rounded top) at 700px and under. Not modal: the chart stays visible. Slides in over `--dur-sheet` (220ms, ease-out), none under reduced motion; no exit animation. Close button 44px, Esc closes, focus returns to the Details button. Sections: Units (48px icon, trait icons 30px on a round backing), Carries and Tanks (each with its own item row), Traits with counts, Positioning (comps), Notes, Comes from / Leads to.
- **Hex board** (`src/ui/HexBoard.tsx`, shared with the editor): 4 rows by 7, hex `--hex-w` x `--hex-h` (64x74; 44x51 on a phone so it fits), odd rows shifted half a hex, cost-colour rim.
- **Elevation tokens:** `--scrim` (the dark layer behind a modal dialog), `--shadow-sheet` and `--shadow-sheet-bottom` (under the side and bottom sheets), `--shadow-pop` (under the tooltip). Black at 0.4 to 0.6 alpha; no component writes a shadow or scrim colour itself.
- **Tooltips** (`src/ui/Tip.tsx`): item icon 64px with its two component icons 36px; augment, hero augment and artifact text with a 72px icon. Hover or keyboard focus shows; a tap pins it on a phone and a tap elsewhere closes it.

## Gates

- Taste `inspect.mjs --app` run on the production build at 1440 and 390; one defect found and fixed (item icons stacked vertically because a column rule leaked into the item row). The tool's `lint.mjs`, `scenes.mjs` and critique rounds were not run (no scroll scenes or marketing page).
- `review-animations`: skipped, there is no motion.
- `break-ui`: no demo toggle built. Worst-case handling is in the CSS: names wrap anywhere, unit rows wrap, a missing icon renders an empty tile, an unknown id shows the raw id.
- `npx impeccable detect` against the running build: one line-length finding, fixed. `audit` and `polish` were not run as separate passes.
- Details view and tooltips (#15): checked by hand in headless Chrome at 1440 and 390 (side sheet, bottom sheet, hex board, hover tip, tap tip, focus return); `impeccable detect` on the dev server clean. `review-animations` and `break-ui` not run (one slide-in; no demo toggle).

## Editor (app screen, Operate mode)

The local editor is the site's chart and cards plus a side sheet; no new components or colours, one new token, `--sheet-w` (440px).

- **Home:** same header with "editor", a bar of key chips (`O` Opener, `T` Transition, `C` Comp), a command input, and a "+ Add" button in each board column heading. Cards gain an **Edit** button (right of the title); Enter or double-click on a card also edits. A starting condition card has a **Delete** button (two clicks) there instead. Shortcuts are off while a sheet is open or an input has focus.
- **Linking on the chart:** every card has a **Link** button. It starts linking: the card's direct links and their cards light up, its own column fades, every other card shows "+ Link" or "Unlink", and a click anywhere on a card toggles the link. A click on a visible line removes it at any time (16px hit area; hover turns the line `--tier-s`). Each edit saves at once; a bar fixed at the bottom says what changed, with Undo and Done (Esc). The link sheet (`L`) stays for notes; in it and in the Links step the same clicks toggle, saved with the sheet.
- **Side sheet:** right of the chart, 440px, accent left border (full width below it on narrow screens). Header with Cancel (Esc), a numbered step list (click a step to open it; edits are kept, unlike Back, and a step that still needs something stops a jump past it), the step, an error line, then Back, Next, Save, and Delete (two clicks) when editing. Save is on every step and gives the same result as clicking Next to the end; on a new board it appears once a tier is picked. The board being built shows in the chart with its path lit and everything else faded; its card scrolls into view.
- **Steps:** Units, Carries/tanks/items, Name and tier, Notes. Search input first (autofocused, 16px), icon tiles under it (mousedown does not take focus, so typing continues after a click). Carry and Tank are toggle buttons; item rows show 32px icons, click to remove. Tier is a radio group of the tier badge colours (S/A/B/C keys also work there).
- **Gates:** driven by hand in headless Chrome (keyboard add, Esc, Back, browser Back, save, edit, delete). Taste `inspect`, `review-animations`, `break-ui` and impeccable `detect`/`polish` were not run on this surface; the editor adds no motion beyond a smooth scroll-into-view (instant under reduced motion).
- Review fixes on #11 (set chooser in the editor header, Name step tier, Publish dialog rows, "k of n" on comps only, Esc on the details sheet): driven by hand in installed Chrome headless over DevTools at 1440 (editor) and 390 touch (site), screenshots read. The Publish dialog's Blocks publish / Warning tags are text first (solid versus dashed bar, filled versus outlined tag), colour only backs them.
