# The admin in direction F ("Quiet red")

Status: drawn on the design canvas, page "F: Admin (Vera)", 15.12.2026. Waiting for Dim and Maria to look at it. Nothing in `app/` has changed for it yet.

The admin keeps everything in `admin.md`: the screens, the Estonian words, autosave, the explicit actions, the phone layout and the messages. Only the look changes, so the move is a token change in `app/src/components/admin/admin.module.css` plus a few component touches, not a rebuild.

## 1. What changes

| | The desk today | The admin in F |
|---|---|---|
| Default theme | Light ("bone" paper, velvet ink) | Night: F itself, true black |
| Second theme | Night (plum) | Day: the same roles on light grey |
| Main button | Ink fill | White fill, black text (black fill in day) |
| Focus and selection | Iris (lavender) | White (black in day), like F's `--focus` |
| Red | Brand mark and destructive actions | Unchanged: the flame, errors, what cannot be undone |
| Green | Saved, paid | Unchanged, brighter on black |
| Buttons | 10 px corners | Pills (999 px), like F |
| Inputs | Bordered boxes | Filled (`--sunk`), no border until focus |
| Panels | White cards with a border | Grouped panels without a border, radius 20 |
| Headings | Onest 600, 24 px | Onest 500, 34 px, tight tracking, like F's titles |
| Pack covers | A colour swatch | The pack's own photo with the Oswald title, as the store shows it |
| Player preview | A plain card | F's glass card over the pack photo |

Oswald stays for photo titles only: the store cover and nothing else. Every other word is Onest.

## 2. Tokens

The token names stay the admin's own, so no component has to change its CSS to follow. Night is the base; day is `[data-theme="light"]`; "Seade" follows `prefers-color-scheme`.

| Token | Night (default) | Day | From F |
|---|---|---|---|
| `--paper` | `#000` | `#f2f2f7` | `--black` |
| `--card` | `#141415` | `#fff` | `--surface` |
| `--sunk` | `#1c1c1e` | `#ececf1` | `--surface-2` |
| `--raise` (new) | `#2c2c2e` | `#e3e3e8` | `--surface-3`: selected nav item, pressed segment |
| `--ink` | `#fff` | `#000` | `--text` |
| `--ink-2` | white 76 % | black 72 % | `--text-2` |
| `--ink-3` | white 60 % | black 56 % | `--text-3` |
| `--rule` | white 14 % | black 10 % | `--line` |
| `--edge` | white 42 % | black 42 % | `--line-2` |
| `--iris` | `#fff` | `#000` | `--focus` (the name stays; it now means focus and selection) |
| `--iris-bg` | `#2c2c2e` | `#e3e3e8` | |
| `--red` | `#ff4d5e` | `#c8102e` | `--red-ink` on black, `--red` on light |
| `--red-bg` | `#c8102e` at 20 % | `#fbe7ea` | |
| `--ok` / `--ok-bg` | `#30d158` / 14 % | `#1c7a4c` / `#e2f3e9` | |
| `--warn` / `--warn-bg` | `#ffb340` / 14 % | `#8a5200` / `#fbefd9` | |
| `--brand` | `#e0162f` | `#c8102e` | `--red-hi` for the flame |
| `--on-ink` | `#000` | `#fff` | text on the main button |
| `--chart` | `#2c2c2e`, today's bar `--brand` | `#e3e3e8` | |

Radii: controls 14, panels and sheets 20, covers and the player preview 26, buttons and chips 999. Spacing does not change.

Destructive fills (the confirm button in a delete dialog) use F's `--red` `#c8102e` with white text in both themes. A destructive button that is not yet confirmed is a red outline, as today.

## 3. The screens on the canvas

1. **Ülevaade**: greeting, four figures, "Vajab tähelepanu" with one button per row, sales for 14 days with today's bar in red, "Jätka", the latest orders.
2. **Pakid**: the store order with grips, the pack photo, address, world and kind, content, ET/EN/RU meters, price, "Esile" switch, status.
3. **Tellimused**: status chips with counts, one row open with its details and the two buttons; the refund line beside them.
4. **Paki muutmine, night**: pack texts in three languages, the card table with the active row and cell, the inspector: "Nii näeb poes" (cover photo, ready photos or upload), Seaded (price locked while published), Aadress (locked), "Nii näeb mängija", "Kustuta pakk" disabled with its reason.
5. **The same, day theme.**
6. **Saving, undo, errors, dialogs**: every save state in words, the offline banner, the undo toast, field errors with the suggested address, the delete dialog, the publish checklist.
7. **Phone, Ülevaade**: attention rows, the money strip, three tiles, latest orders.
8. **Phone, Pakid**: rows with the photo, status, facts and meters; the filter row scrolls sideways.
9. **Phone, cards**: the Kaardid / Tekstid / Seaded switch, one language at a time, card blocks, the composer.
10. **Phone, Veel**: the sheet with the other sections, the theme switch, "Ava sait", sign out.

Card texts, names, e-mail addresses and figures on the canvas are invented samples.

## 4. Building it

1. Replace the values in `.desk`, `.desk[data-theme="night"]` and the `prefers-color-scheme` block of `admin.module.css` with the table above: night as the base, light under `[data-theme="light"]` and under `prefers-color-scheme: light` when no theme is chosen. The theme switch defaults to night.
2. Buttons, chips and the segmented control: radius 999. Main button `--ink` on `--on-ink`.
3. Inputs: `--sunk` fill, transparent border, `--iris` border on focus.
4. Panels: drop the border in night, keep a hairline (`--rule`) in day; radius 20.
5. Nav: the current item gets `--raise` and weight 600, no left bar.
6. Save status: a pill with a coloured dot before the words.
7. Pack cover in the editor and the player preview: reuse the store's photo card and F's glass card from the public pages rather than drawing new ones.
8. Check contrast in both themes: `--ink-3` on `--card` and the warn and red texts on their backgrounds.

This waits until the public screens are on F (the restyle in progress), so the shared tokens exist first.

## 5. Every screen (16.12)

Measured on the built admin at 1920 (full HD), 834 (iPad, touch), 390 (iPhone) and 412 (Android) px. The boards are on the admin design canvas, page "Every screen (16.12)".

**Width decides where the menu is.**

| Width | Menu |
|---|---|
| 1200 px and wider | The sidebar with words and groups. |
| 768 to 1199 px | A rail, 92 px: each icon with its word under it ("Sooduskoodid" is "Koodid" there). Touch has no hover, so an icon alone did not say where it leads. |
| Under 768 px | The tab bar (Ülevaade, Pakid, Tellimused, Veel) and the Veel sheet, as in the phone pass. |

**Touch decides how big things are.** `@media (pointer: coarse)` in `admin.module.css` and `card-table.module.css`: on any touch screen (an iPad, an Android tablet, a touch laptop) every button, chip, segmented control, language tab, row menu, level picker and breadcrumb link is at least 44 px; inputs are 16 px so iOS does not zoom; keyboard hints (Ctrl K, Ctrl+D, Enter) are not shown. A mouse keeps the compact desk.

**Pildid is a map of the site.** Every photo place is drawn in the spot and shape it has on the site: the home collage (one tall photo and two stacked), the three worlds as cards, the age screen and the surprise card. A tap or a click opens the picker:

- 1200 px and wider: a panel on the right, 480 px; the map moves left of it, so the changed photo stays in view.
- Narrower: a sheet from the bottom (up to 92 % of the screen, a grab handle, drag down to close).
- In it: the photo cut as on the site (phone, card or wide), its state, "Lae oma pilt üles", "Vaikimisi tagasi" and the 28 photos (5 columns, 4 on a phone, 3 under 360 px), the chosen one ringed with a check, the default marked "Vaikimisi". Every choice saves at once.
- It is a native modal `<dialog>`: Escape, a tap beside it, "Sulge" and Android's back gesture close it.

On a phone the whole page now fits in about one and a half screens (it was about five).

## 6. For someone who is not a computer person (16.12)

One pass over every admin page with a beginner's eyes. The screens stay where they were; the words changed, and every save now shows where the person typed. Before and after shots are on the admin design canvas, page "Simple and comfortable (16.12)".

- **Saved, right where you typed.** When a field's change reaches the server, a green "✓ Salvestatud" shows next to its label for 2.4 s (`tickSaved` in `autosave-form.tsx`, drawn from `data-saved` in `admin.module.css`). A field typed on while its save was running waits for its own save. The top bar keeps the status for the whole admin.
- **One sentence under each title.** `PageHead` takes a `lead`: what the page is for and what to tap. Every list page has one (Pakid, Ajakiri, Lehed, Pildid, Tellimused, Sooduskoodid, Loojad, Kasutajad).
- **No keyboard talk in the open.** Shortcuts are folded into one "Kiirklahvid" line under the cards (gone on touch screens) and listed in the search's help; hints say what to tap or drag.
- **Plain words.** "Oluline muudatus: küsi uuesti nõusolekut" (was "Materiaalne muudatus: tõsta versiooni"), "Laadi alla Exceli jaoks" (was "CSV"), "Tasuta proovikaarte", "Nimi ja kirjeldus", "Viimati muudetud". A subheading, a list, a quote, bold, italic and a link are buttons on every screen, with a live preview beside the text, not marks to learn (17.12).

## 7. Proovi läbi: try a pack before it goes live (16.12)

A new pack (or one coming back from the archive) is played through once, exactly as a buyer will play it, before it is published. Nothing is blocked: it is the next step the admin is shown.

- **In the editor** a pack that is not live shows one panel above the cards: "Proovi enne avaldamist läbi" with the "Proovi läbi" button; after a try "✓ Läbi proovitud 16.12.26, 14:04"; after an edit "Muutsid pakki pärast proovimist". On a phone the same panel sits under the view switch; "Proovi läbi" is also in the top bar's "…" and in each row's menu on Pakid. "Proovi läbi" sends any waiting save first, then opens the game in the same tab (no new tabs).
- **The game is the real one**, at `/et/play/<pack>`: an admin may open a pack that is not live. Over it a bar says "Proov", that only she sees it, has ET / EN / RU to try every language, and "Tagasi muutma" ("Muuda" on a narrow phone). The store page of the pack shows the same bar, and its main button plays instead of paying. A try does not count as play (no "continue" saved on the account).
- **Tried means reached the end.** A card pack: its last card. A GAME ROOM pack: every scenario finished; the note under each finished one says "Proovitud 1 / 2" and links the ones left (kept on that device). Then the note says "✓ Proovitud" and the pack keeps the time and a fingerprint of what was played (`packs.tried_at`, `tried_hash`, `src/domain/play/tried.ts`). The fingerprint covers what a player sees (title, tagline, the cards or scenarios in order, every language), not the price, status or store order; any such change after the try shows as "changed".
- **The publish dialog** reads it fresh. Tried and unchanged: one more ✓ line, "Avalda" as before. Not tried or changed: an amber note, "Proovi läbi" is the main button, and publishing stays possible as "Avalda proovimata".
