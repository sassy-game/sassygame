# SASSYGAME admin: interaction spec

The redesign of `/admin`, written to be implemented from. The frames are on the private design canvas, on the pages **Admin: desktop** (14 frames) and **Admin: phone** (5 frames). The canvas link is in the private handover notes, never in this repository.

- **Who uses it:** Maria most of the time, often on a phone, in long sessions of typing cards in Estonian, English and Russian. Dim sometimes.
- **Language:** Estonian only. Every label below is the text to ship.
- **Goal:** nothing to save by hand, everything visible and reachable from where you are, and every change on screen at once.
- **Works with either public design.** The admin has its own tokens. The only piece of the public design inside it is the player preview, which renders the real player component.

CSS sketch with all tokens and component styles: [admin-desk.css](admin-desk.css). It is the stylesheet of the canvas frames, not wired into the app.

## What changes compared with today

Existing records already autosave (900 ms, retries, a status bar at the bottom). This redesign keeps that and removes the remaining forms:

| Today | Redesign |
|---|---|
| "Lisa kaart" form, one card at a time; "Muuda" opens a card | Cards are a table you type in. Enter makes the next card. |
| One language tab at a time | Three languages side by side on desktop; one at a time on a phone |
| "Loo pakk" / "Loo artikkel" / "Loo kood" forms | The record is created at once as a draft and opens for editing |
| Whole-form save, then `router.refresh()` | One field is sent at a time; the screen updates before the server answers |
| ↑ / ↓ buttons to reorder | Drag, or Alt+↑ / Alt+↓ |
| `window.confirm` for every delete | Cards and steps: delete at once with 7 s undo. Everything else: a dialog that states the consequence |
| Status bar at the bottom of each form | One status in the top bar for the whole admin |
| Separate edit pages for codes, creators, orders, users | Edited or opened in the list itself |
| Status is a select among the fields | "Avalda" and "Peida poest" buttons, with a checklist before publishing |

## 1. The look: a desk

- **Light by default.** The brand tokens turned inside out: bone ground, velvet ink. It is easier to read for hours than light text on dark, and it tells Maria at a glance that she is in the admin and not in the app.
- **Night theme.** `data-theme="night"` maps the same roles onto the app's dark tokens. Follow `prefers-color-scheme`, with a manual switch in the "Veel" menu and the sidebar foot.
- **Colour roles.** Ink is the main button. Iris (a deep lavender) marks focus, selection and links. Crimson is only for the S mark, destructive actions and errors, so a red button always means "this cannot be undone".
- **The one dark thing** is the player preview ("Nii näeb mängija").
- **Type:** the site's one face only (Manrope since 20.12, Onest before). 15px base on desktop, 16px on phones (inputs at 16px stop iOS zooming). Tabular numerals for money, counts and dates.

| Token | Light | Night | Contrast, light |
|---|---|---|---|
| `--paper` (page) | `#f6f1ee` | `#140b12` | |
| `--card` (panels, inputs) | `#ffffff` | `#21141d` | |
| `--sunk` (table heads, tracks) | `#ede5e1` | `#1b1018` | |
| `--ink` (text, main button) | `#1b1118` | `#f4ece8` | 16.4 on paper |
| `--ink-2` (secondary text) | `#55444e` | `#b3a2ab` | 8.1 on paper, 7.3 on sunk |
| `--ink-3` (captions, placeholders) | `#75636d` | `#9a8794` | 5.0 on paper, 4.5 on sunk |
| `--rule` (dividers) | `#e3d9d4` | `#3b2634` | |
| `--edge` (control borders) | `#8d7b85` | `#7a5a6e` | 4.0 on card |
| `--iris` (focus, selection, links) | `#5a3ea6` | `#b9a6e8` | 7.9 on card |
| `--red` (destructive, errors) | `#b8102b` | `#ff8a9b` | 6.7 on card |
| `--ok` | `#1c7a4c` | `#8fd1a8` | 5.3 on card, 4.6 on its tint |
| `--warn` | `#8a5200` | `#f0c27a` | 6.4 on card, 5.7 on its tint |

Sizes: controls 40px tall on desktop and 44–46px on phones; radius 8 for inputs, 10 for buttons, 14 for panels; table rows 52px.

### 1.1 Motion

Motion only answers what the person did: it shows where something came from and where it went. Nothing moves on its own.

| Token | Value | Used for |
|---|---|---|
| `--dur-fast` | 120ms | hover, press, colour changes; anything leaving |
| `--dur-mid` | 200ms | fades, a dialog settling, a row opening, a disclosure growing |
| `--dur-slow` | 280ms | travel: a sheet sliding up, rows gliding to a new place |
| `--ease` / `--ease-in` | out / in | arriving / leaving (leaving is always quicker) |
| `--lift`, `--zoom`, `--slide`, `--press` | 8px, 0.97, 100%, 0.96 | how far things travel; all zero with "less motion" |
| `--rise`, `--dur-sheet` | 28px, 460ms | a phone sheet arriving; 0 and `--dur-fast` with "less motion" |

- **Dialogs** fade in and settle from 97%; **sheets** (phone) rise 28px into place over 460ms with `--ease` while the scrim fades in (200ms), and can be dragged down to close from their handle or head (`sheet-drag.ts`). Closing takes 200ms with `--ease-in`; the content stays until it has left (`useLinger`). With "less motion" a sheet only fades (120ms).
- **Lists that change order** (the card table) glide: each row moves from where it was to where it is (`useFlip` in `motion.ts`); a new row fades in. Rows off screen do not animate.
- **A row opening in place** and a **row menu** fade in from a few pixels above. **Disclosures** grow to their height where the browser can.
- **Waiting for a page:** `app/admin/loading.tsx` shows the page's outline, only if it takes longer than ~150ms.
- **Less motion** (`prefers-reduced-motion`): nothing slides, glides or scales; fades stay, so changes are still visible.

## 2. Save model

There is no Save button anywhere in the admin.

### 2.1 What saves, and when

| Control | Saves | Examples |
|---|---|---|
| Text input, textarea | 800 ms after the last keystroke; at once on blur; at once on Ctrl/Cmd+S | titles, descriptions, card text, steps, article text, notes |
| Card or step cell, Enter | At once, then focus moves on | see "Card table" |
| Address (slug) | On blur only, after the availability check | pack, scenario, article, creator |
| Number, price, date | On blur, and only when the value is valid | price, "Proovikaarte", percent, dates, "Kasutusi kokku", timer |
| Select, segmented control, switch, checkbox, colour, level | At once | intensity, "Tõsta esile", "Aktiivne", related packs, card level |
| Reorder | At once on drop | packs, cards, scenarios |
| Image | Upload starts on pick or drop; the image key is saved when the upload ends | "Kaanepilt" |

Rules:

- **One field per request.** The client sends `{ id, field, locale?, value }`, not the whole form. Card text is one request per cell.
- **The screen first.** The new value shows at once. The server's answer only confirms it or marks it failed.
- **In order.** One request per record is in flight at a time. Later changes to the same field replace the one waiting.
- **Invalid values are never sent.** The field shows its error and the last valid value stays saved.
- **Retries:** after 2, 5, 10 and 20 s, again when the browser comes back online, and on "Proovi uuesti". After the fourth failure the field and the status show "Ei salvestunud".
- **Offline:** the queue is kept in memory and in `localStorage` (`sg-admin-queue`), so it survives a reload. It is sent when the connection returns.
- **Session expired (401):** the status reads "Logi uuesti sisse" with a link that opens sign-in in a new tab. The queue is kept and sent after sign-in.
- **Two devices at once:** last write wins, per field. When the window gets focus again, the record is fetched and fields the user is not editing are refreshed.

### 2.2 What stays an explicit action, and why

| Action | Control | Why it is not automatic |
|---|---|---|
| Publish | "Avalda" → `PublishDialog` with a checklist | Changes what customers see and can buy |
| Hide from the store | "Peida poest" → `UnpublishDialog` (archive or draft) | Buyers may lose access |
| Price of a published pack | `LockedField` + "Muuda hinda" → confirm | The next buyer pays the new price at once |
| Address of a published pack or article, creator address | `LockedField` + "Muuda" → confirm | Old links stop working |
| Kind of a pack | Select; refused when the cards do not fit | Would orphan the cards |
| Create a record | One click or one row, see 2.3 | Must be intended |
| Bulk paste | Preview, then "Lisa N kaarti" | Creates many records |
| Delete a card | At once, with 7 s undo | Frequent and cheap to undo |
| Delete a pack, scenario, article, code, creator | `ConfirmDialog` | Cannot be undone |
| Delete an account | `TypedConfirmDialog` (type the e-mail) | Cannot be undone, affects a person |
| "Märgi tagastatuks" | `ConfirmDialog` | Takes the pack from the account |
| "Võta ära" (revoke) | `ConfirmDialog` | Takes the pack from the account |
| "Anna pakk" (grant) | Button, then a toast with "Võta tagasi" | Gives away paid content |
| Publish a legal page | "Avalda muudatused" → dialog with the material-change tick | Legal text, and may make every user accept again |

### 2.3 Creating records

Nothing has a "Loo" form. A record exists as soon as it has its minimum.

| Record | How | Created with |
|---|---|---|
| Pack | "+ Uus pakk" → `KindPicker` (six kinds) → the editor opens with the Estonian title focused | status `draft`, the chosen kind and its world, position last, address `uus-pakk-xxxx` |
| Scenario | "+ Lisa stsenaarium" → the editor opens | title empty ("Nimetu stsenaarium"), next position |
| Article | "+ Uus artikkel" → the editor opens | status `draft` ("Nimetu artikkel") |
| Code | "+ Uus kood" → `NewRow` at the top of the table | Created on blur of "Kood" when it is 3–32 characters of `A–Z 0–9 _ -` and free. Starts at 10 % and **switched off** |
| Creator | "+ Uus looja" → `NewRow` at the top | Created on blur of "Nimi". Commission 10 % |
| Card | Enter in the new-card row | See "Card table" |

- **Addresses follow the title.** Until a pack or article is first published, its address is rebuilt from the Estonian title each time the title is saved. Editing the address by hand stops that.
- **Empty drafts do not pile up.** A new pack, scenario or article that still has no text and no cards when the user leaves is deleted.

### 2.4 Delete with undo

- The row disappears at once and an `UndoToast` shows for 7 s: "Kaart 6 kustutatud · Võta tagasi". Ctrl/Cmd+Z does the same while the toast is up.
- The delete request is sent when the toast runs out, or when the user leaves the page (`pagehide`, with a keepalive request). There is no soft-delete column, and none is needed.
- Bulk paste uses the same toast: "Lisatud 24 kaarti · Võta tagasi".

### 2.5 The status indicator (`SaveStatus`)

One per admin, at the right of the top bar. `role="status"`; `role="alert"` when failed.

| State | Text | When |
|---|---|---|
| `idle` | "Kõik salvestatud" | Nothing waiting |
| `saved` | "Salvestatud 12:40" | For 3 s after a save, then back to `idle` |
| `saving` | "Salvestan…" | Only if a request has been running for over 400 ms |
| `offline` | "Ühenduseta · 3 muudatust ootel" | The browser is offline or requests cannot reach the server |
| `failed` | "Ei salvestunud" + "Proovi uuesti" | After the fourth retry |
| `auth` | "Logi uuesti sisse" | The session expired |

In `offline`, an `OfflineBanner` under the top bar adds: "Ühendus puudub. Võid edasi kirjutada: 3 muudatust on selles seadmes ja salvestuvad, kui ühendus taastub. Ära sulge seda akent."

### 2.6 Field and row states

`Field` states: `default`, `focus`, `saved` (the word "salvestatud" replaces the counter for 2 s), `invalid` (red border, message under the field, nothing sent), `failed` (red border, "Ei salvestunud. Proovi uuesti"), `locked` (dashed, with a "Muuda" button).

`CardRow` states: `default`, `active` (iris bar on the left), `saving` (a small spinner in the gutter, after 400 ms), `failed` (red tint, message in the row, text kept), `removed` (hidden, undo toast up), `new` (the empty last row). `CardCell` states: `default`, `focus`, `missing` (hatched, "tõlge puudub"), `invalid` (red frame).

### 2.7 Leaving a page

- With changes waiting and a connection: navigation waits for the queue to empty (normally under a second), then goes.
- With changes waiting and no connection, or in `failed`: a dialog, "3 muudatust on salvestamata. Need on selles seadmes alles." with "Jää siia" and "Lahku". The browser's own warning is the last resort for closing the tab.

## 3. Navigation

### Desktop

- **Sidebar** (232px), in groups:
  - Ülevaade
  - **Sisu:** Pakid, Ajakiri, Lehed
  - **Müük:** Tellimused, Taganemised, Sooduskoodid, Kinkekaardid, Kirjad, Loojad
  - **Inimesed:** Kasutajad
  - Foot: "Avalehele", the signed-in e-mail, the theme switch.
- **Counts** beside Pakid and Ajakiri (totals) and Tellimused (orders pending longer than 30 minutes, in the warning colour) and Taganemised (the ones not dealt with, in the same colour).
- **Under 1200px** the sidebar shrinks to icons with tooltips.
- **Top bar:** breadcrumbs on the left (each part a link), then `SaveStatus`, then search.
- **Search everywhere** (`CommandSearch`, Ctrl/Cmd+K): packs by title and address, card text, articles, orders by reference or e-mail, users by e-mail, codes. Results are grouped by kind; Enter opens the first.

### Phone (under 768px)

- **Four tabs** at the bottom: Ülevaade, Pakid, Tellimused, Veel.
- **"Veel"** opens a sheet over the tab bar with Ajakiri (with its count), Lehed, Sooduskoodid, Loojad, Kasutajad, the theme switch, the signed-in e-mail, "Ava sait" and "Logi välja". Rows are 52px; the sheet's bottom padding is `calc(16px + env(safe-area-inset-bottom))`.
- **Top bar:** back arrow inside a record, the title (the screen's only title: the page `h1` is visually hidden on a phone), the save status as an icon, search, and the screen's own action in the bar slot (`BarAction` in `shell.tsx`): a 44px "+" on list pages, "…" in an editor. In `offline` and `failed` the status is written out in a banner.
- **Editors** (pack, scenario, article, legal page; marked `data-editor`) hide the tab bar. In the pack editor the card composer takes its place.

## 4. Keyboard

| Where | Keys | Does |
|---|---|---|
| Anywhere | Ctrl/Cmd+K | Search everywhere |
| Anywhere | Ctrl/Cmd+S | Send waiting changes now |
| Anywhere | Esc | Close a dialog or menu; leave the field |
| Anywhere | ? | Show this list |
| A list | / | Focus the list's search |
| A list | ↑ ↓, Enter | Move between rows, open the row |
| A list with order | Alt+↑, Alt+↓ | Move the row |
| Card or step cell | Enter | Save and go to the same language in the next row. On the last row, start a new card |
| Card or step cell | Shift+Enter | Line break |
| Card or step cell | Tab, Shift+Tab | Next or previous language; past the last one, the next row |
| Card cell | ↑ ↓ on the first or last line | Row above or below |
| Card row | Alt+1 … Alt+5 | Set the level |
| Card row | Alt+T | Switch type, where the pack allows two (Valik / Ülesanne) |
| Card row | Ctrl/Cmd+D | Duplicate |
| Card or step row | Ctrl/Cmd+Backspace | Delete, with undo |
| After a delete | Ctrl/Cmd+Z | Undo, while the toast is up |
| Card cell | Paste of several lines | Opens bulk paste with the lines filled in |

## 5. Lists: shared behaviour

- **Search** filters as you type. Packs, articles, codes and creators filter in the browser. Orders and users ask the server, 250 ms after the last keystroke, and keep the query in the URL.
- **Filter chips** (`FilterChips`) carry counts. One choice per group. The choice is kept in the URL.
- **Inline switches** save at once: "Esile", "Aktiivne".
- **Order** changes by dragging the handle or with Alt+↑ / Alt+↓, and is saved on drop.
- **A row opens** either its editor (packs, articles, legal pages) or in place (`RowDetail`: orders, users, creators).
- **Language meters** (`LangMeter`) show how much of a record exists in ET, EN and RU. A short amber bar means translations are missing.
- **Headers stay** in view while a long table scrolls.
- **No results** always names the search and the active filter, with "Tühista otsing ja filter".

## 6. Screens

### 6.1 Ülevaade

- **Head:** the date, and three create buttons: "Uus pakk" (main), "Uus artikkel", "Uus sooduskood".
- **Four figures:** "Müük täna", "Müük (kuu)", "Kasutajaid", "Avaldatud pakke". Each has one line under it (orders counted, new this week, drafts waiting).
- **"Vajab tähelepanu":** a list, each line with one button that goes straight to the place:
  1. buyers who withdraw from a purchase, with the day the money must be back
  2. an order that is paid but opened nothing, because the gift card that was to pay a part of it had run out
  3. the same pack or bundle paid for twice by one person
  4. a letter that failed twice: a gift card's, a present's, a withdrawal's confirmation, a buyer's own (the morning runs go on trying, five times in all)
  5. an order still waiting for its payment after 60 minutes
  6. a published pack with missing translations ("Ava kaart" opens the first such card), a draft pack, a legal page with an unpublished draft
- Eight lines show; the rest are folded under "Näita veel N".
- **"Viimased tellimused":** five rows, with "Kõik tellimused".
- **"Jätka":** the three records edited last, of any kind.
- **"Müük, viimased 14 päeva":** bars per day, with the total and the best day in words.

### 6.2 Pakid

- One table in store order. Columns: drag handle, pack (cover, title, address), "Maailm · tüüp", "Sisu", "Keeled" (three meters), "Hind", "Esile" (switch), "Olek", row menu.
- Filters: world, status. Search by title or address.
- Row menu: Eelvaade, Poe leht, "Liiguta üles", "Liiguta alla", Peida poest / Avalda, Kustuta. Moving works from the menu on a phone too, where there is no dragging.
- A row click opens the editor.

### 6.3 Pack editor

Three zones on one page, no tabs:

1. **"Paki tekstid"** (`I18nTrio`): Pealkiri, Lühikirjeldus, Kirjeldus, Millal mängida, each with Estonian, English and Russian side by side. Collapsible; the panel remembers its state per user.
2. **The card table** (or the scenario list, for the kind Stsenaariumid).
3. **The inspector** (344px, right): Seaded (Tüüp ja maailm, Intensiivsus as five buttons, Hind, Proovikaarte, Aktsentvärv, "Tõsta esile"), Kaanepilt, Aadress, "Nii näeb mängija", "Kustuta pakk".

- **Head:** the title (mirrors the Estonian title), a line of facts, the status tag, "Eelvaade", and one status button: "Avalda" for a draft, "Peida poest" for a published pack, "Avalda uuesti" for an archived one.
- **Under 1280px** the inspector becomes a drawer behind a "Seaded" button: a dialog that keeps the focus and gives it back to the button when it closes.
- **Hind and Aadress** are plain fields in a draft and `LockedField`s once published.
- **"Kustuta pakk"** is disabled when the pack has orders, with the reason beside it: "Pakil on tellimusi, seda ei saa kustutada. Peida see poest: ostnud näevad pakki edasi."
- **"Nii näeb mängija"** follows the active card and the language of the focused cell.

### 6.4 Card table (`CardTable`)

- **Columns:** handle, number, "Tase", then one column per visible language, then the row menu.
- **Column heads** show how complete each language is ("Vene · 7/8", amber when incomplete).
- **Visible languages:** ET / EN / RU / Kõik. All three by default from 1100px of table width; below that, Estonian plus one.
- **Filters:** "Kõik", "Tõlge puudu". The "Tase" head opens a level filter.
- **The last row is always an empty card.** Its Estonian cell reads "Kirjuta uus kaart ja vajuta Enter". A new card takes the level of the card above it.
- **A card is created** when its Estonian text is first saved. For "Valik" that is when both Variant A and Variant B have Estonian text; until then the row is local and says "Täida A ja B".
- **Estonian is required.** Clearing it shows "Eesti tekst on kohustuslik." and keeps the last saved text.
- **Missing translations** are allowed. The cell is hatched and the player sees the Estonian text.
- **Row menu:** Tee koopia, Tõsta algusesse, Tõsta lõppu, Muuda tüüpi (where allowed), Kustuta.
- **A shortcut line** stays under the table, with the count per level at its right.
- **Over 150 cards** the table renders only the rows in view.

Rows by card type:

| Type | Cells per language |
|---|---|
| Küsimus, Ülesanne, Väljakutse | One text |
| Valik (see või too) | "Sissejuhatus" (optional), A, B |
| Arvamine | "Küsimus", then A and B: both filled or both empty |

**Bulk paste** (`BulkPasteDialog`, "Kleebi hulgi"):

- Two modes, as today: "Lisa uued kaardid" and "Lisa tõlge olemasolevatele (N)".
- Settings: Keel, Tüüp (when the pack allows two), "Tase (vaikimisi)".
- The format is today's: one card per line, `[3]` sets the level, `A | B` or `sissejuhatus | A | B` for choices, 500 lines at most, nothing is saved if any line has an error.
- New: pasting three columns from a spreadsheet fills ET, EN and RU at once.
- A live summary: "Lisandub 3 kaarti: 2 × tase 1, 1 × tase 2. Vigu ei ole." Errors are listed by line number.
- It opens by itself when several lines are pasted into a card cell.

### 6.5 Scenario editor

- **Paired fields** (`PairedFields`): the language being edited, with the Estonian text beside it when "Eesti tekst kõrval" is on. Both sides can be edited. Fields: Pealkiri, Lühikirjeldus, Sissejuhatus, Mida on vaja, Reeglid (one rule per line), Stsenaarium.
- **"Stsenaarium":** the scenario itself, one plain text per language (Maria, 26.12: no steps and no timer). An empty line starts a new paragraph. Players see it on a page of its own after "Alustame". A scenario written in steps before that opens here as one text.
- **Inspector:** how long it takes ("Vähemalt", "Kõige rohkem", in minutes; both empty: no time is shown), Aadress, Kaanepilt, "Nii näeb mängija", "Kustuta stsenaarium".
- Publishing belongs to the pack, not the scenario.

### 6.6 Article editor

- **A writing column** 760px wide: Pealkiri (large), Lühitutvustus, Tekst. The same language switch and "Eesti tekst kõrval" as the scenario editor.
- **Inspector:** Avaldamine (status tag, "Avaldamise kuupäev", Autor), Keeled, Aadress, Kaanepilt (the photo above the article's title; until she adds one, the ready photo the site shows there), "Seotud pakid" (checkboxes with search, 12 at most), "Kustuta artikkel".
- **Head:** word count and reading time, the status tag, "Vaata", and "Avalda" or "Peida".
- A future "Avaldamise kuupäev" shows the tag "Ajastatud" with the date.

### 6.7 Legal page editor

The one editor with a draft.

- The text autosaves to a **draft**. Users keep seeing the published version.
- With a draft that differs, a banner shows: "Mustandis on avaldamata muudatused. Kasutajad näevad versiooni 3, kuni avaldad." with "Näita erinevusi", "Loobu mustandist" and "Avalda muudatused".
- "Avalda muudatused" opens a dialog with one tick: "See on materiaalne muudatus". Ticked, the version rises and every user accepts the terms again at next sign-in.
- **Inspector:** the three pages with their versions, when the draft was last changed, and what publishing will do.
- **Needs a migration:** `pages.draft_title` and `pages.draft_body` (nullable, same shape as `title` and `body`). Without it, keep today's behaviour: direct autosave, and "Materiaalne muudatus: tõsta versiooni" as a separate button with a confirm.

### 6.8 Sooduskoodid

- One editable table (`EditableTable`). Columns: Kood, Soodustus, Looja, Kehtib, Kasutusi, Aktiivne (switch), Olek (computed: Kehtib, Tulekul, Täis, Aegunud, Väljas), Märkus, row menu.
- A click on a cell edits it; leaving the cell saves it.
- Dates, uses and the discount are saved when the field is left.
- "Soodustus" is a % / € switch with one number. Switching the unit clears the other value, so exactly one is ever set.
- Filters by computed status. Search by code or note.
- Row menu: Kopeeri kood, Kustuta kood.

### 6.9 Loojad

- **Table:** Nimi, Link (with "Kopeeri"), Vahendustasu, Koodid, Makstud tellimusi, "Aktiivne (link töötab)" as a switch. Name, percentage and switch are edited in the row.
- **A row opens** (`RowDetail`) to E-post, Märkus, the address (locked once any order used it) and sales by month.
- **"Müügiaruanne"** sits under the table on the same page: month arrows, "Kõik kuud", "Laadi alla CSV", and a "Kokku" row. The line under it says refunds are left out and the current percentage is used.

### 6.10 Tellimused

- **Status chips with counts:** Kõik, Ootel, Makstud, Ebaõnnestunud, Katkestatud, Tagastatud.
- **Search** by e-mail or reference.
- **Columns:** Aeg, Viide, E-post, Pakk ("Kinkekaart" for a gift card, "Kingitus: …" for a pack or the bundle bought for someone), Summa (the discount and the gift card's part beside it), "Kood · looja", Olek.
- **A row opens in place** with Konto (a link to the user), Hind, Soodustus, Makstud summa, Looja, Makseviis, Makstud, "Pakk kontol", and two buttons: "Märgi tagastatuks" and "Anna pakk käsitsi".
- A button that does not apply is disabled, with the reason beside it.
- The line beside the buttons: "Raha tagastad käsitsi Montonios. Siin märgid tellimuse tagastatuks ja pakk kaob kontolt." When the same pack is paid for with another order too, the pack stays, and the question says so.
- **"Kontrolli makset"** on an order that waits asks the payment provider what became of it. The night run asks the same by itself after an hour; an order nobody pays is closed after 14 days (after a day, if the payment page was never opened).
- **Money taken back** by the bank or in the payment provider's page marks the order refunded and closes the pack by itself. It never opens again from a late notice.
- **A present's row** also has the part "Kingitus": from whom and the message, whether it has been opened and by whom, where its letter is, and the gift card given in place of a game the receiver already had. While it waits: the receiver's address (saved when the field is left; once a letter has gone, a new address also means a new link, and the old one stops), "Kopeeri kingituse link" and "Saada kiri uuesti", which asks first. Marking it refunded stops the link, or takes back what the receiver got from it.
- 50 rows per page, "Uuemad" and "Vanemad".

### 6.11 Kasutajad

- **Search** by e-mail. Without a search, the 50 accounts seen last.
- **Columns:** E-post, Konto loodud, Viimati nähtud, Keel, Pakke.
- **Links between pages** carry ids, never an e-mail: `/admin/users?konto=<id>`, and `/admin/orders?konto=<id>` or `?avaldus=<id>` for one person's orders.
- **A row opens in place** with the account's details, "Pakid (N)" (each with "Võta ära"), a pack select with "Anna pakk", links to the account's orders, and "Kustuta konto".

### 6.12 Kirjad

- **Three figures** (wide screens): who asked for offers, by language; letters sent today of the day's limit; where answers go.
- **"Pood saadab ise":** a row per letter with when it goes, to whom, whether it is on and how many in 30 days. A tap opens its editor. The shop's own letters are "alati"; the two reminders have a switch in the row.
- **A reminder's settings** (`MailSettingsForm`, above the texts): "Saada seda kirja" (`SwitchRow`) and the days, the discount and how long its code works, each with − and + (`StepperRow`, nothing is typed). Saved on their own, and the letter beside them is drawn again. The second reminder says so when it cannot go because the first one is off.
- **"Sinu kirjutatud":** the letters she writes herself, for everyone who asked for offers: on their way first, then drafts, then the ones that went. "+ Uus kiri" (a round + in the bar on a phone) makes a draft and opens it; one never touched goes away after an hour.
- **"Sinu ettevõte":** the name, registry code and answer address under every letter. A made-up example until the name is filled in.
- **A letter's editor** (`AdminForm autosave`): subject, heading, text and button in three languages, and beside them the letter as it will look, drawn by the server from what is typed (on a phone behind "Vaata kirja"). An emptied field goes back to the original text.
- **Words the shop fills in** ("{kood}") have a button each; one the letter does not know is refused under its field.
- **Reminders go only to people who asked for offers.** The discount code in the second one belongs to one person and one pack, works once, and is not listed under Sooduskoodid.
- **"Saada proov mulle"** sends exactly what is shown, only ever to the signed-in admin's own address.
- **Her own letter's editor** (`LetterBlocks` in `AdminForm autosave`): the subject, the line under it, and the letter's parts (Pilt, Pealkiri, Tekst, Mängud, Sooduskood, Nupp), each a row that says what it holds. A tap opens its fields under it, one at a time; the grip moves it (`block-drag.ts`, as in the card table); ✕ takes it out, with 7 s to take it back. An unfinished part is kept and left out of the letter. A picture is chosen in the same picker as on Pildid (`PhotoPicker`).
- **"Saada kõigile…"** (`CampaignSend`) saves the letter, then says how many people get it, in which languages, how many letters go today and when the last ones do. What would go wrong (no subject, a code that does not work) stands there in place of the button; what she should only know (a translation missing, a code that ends too early) is a note. "Tagasi" has the focus, never the sending.
- **A letter that has gone** cannot be changed or deleted: its page shows how many got it and what they got. "Tee koopia" makes a new draft of it; "Peata saatmine" stops the letters that have not gone yet.
- What is not hers to change is said by the letter itself: the order's facts, the 14-day sentence, how long a code works.

### 6.13 Kinkekaardid

- **A row per card**, sold or given: the code with "Mark ostis" or "Kingitud haldusest" under it, Summa, Alles, Olek (Kehtib, Kasutatud, Aegunud, Tühistatud), Kehtib kuni. A card whose payment never came is not listed. Search by code, name, e-mail or order; the newest 100 are shown.
- **A row opens in place** with who gave it and the message, where its letter is, the order it came from, and what it paid for.
- **"Paranda":** the receiver's address (saved when the field is left) and a note. Once a letter has gone, a new address also means a new code, and the old one buys nothing. **"Saada kiri uuesti"** asks first.
- **A code is as good as money**, so it never goes into an address or a log: the search takes a whole code and opens the card by its id.
- **"Tühista kaart"** only for a card given from here. A bought card stops when its order is marked refunded.
- **"+ Kingi kaart"** opens a short form: amount, receiver, from whom, language, message, day, note. The letter goes when the button is pressed, so it is an explicit action.
- **"Summad poes":** up to six amounts (1 € to 500 €), each saved when its field is left, and a tick that takes gift cards off sale.
- Sales figures count a gift card when it is bought; what it later pays for is not counted again.

### 6.14 Taganemised

- **A row per statement** sent from "Taganen lepingust" on the site: Saabus, Nimi, Tellimus (the number and what was bought, or the buyer's own words in quotes when no order was found), "Kas õigus on?", "Raha tagasi hiljemalt", Olek.
- **"Kas õigus on?"** is worked out when the statement comes and does not change later: "Jah, kuni 12.01", "Ei, pakk avati kohe", "Ei, aeg lõppes 12.01", "Ei, tellimus on maksmata", "Raha on juba tagasi", "Tellimust ei leitud".
- **"Raha tagasi hiljemalt"** is 14 days after the statement came. It stands where there is a right, and where no order was found (nobody knows yet); a passed day is red.
- **Chips with counts:** Uued (oldest first, their money is due first), Lahendatud, Kõik (newest first).
- **A row opens in place** with one sentence on what to do next, what the buyer wrote, the e-mail and whether it is the order's own, where the confirmation letter is, the order, and how much of a gift card is spent or whether a present is opened.
- **"Märkus endale"** saves itself. **"Ava tellimus"** goes to the order, where "Märgi tagastatuks" also closes the statement. **"Märgi lahendatuks"** closes it without touching the order; "Märgi uueks" takes that back.
- **No money moves from here.** The owner gives it back in the payment provider's own page.

## 7. Phone

The phone pass (`docs/design/phone-pass.md`, section 3) is built at the admin's phone breakpoint (under 768px), like the rest of the phone layout. Everything here is hidden from 768px up (`.phoneOnly`); what the phone replaces is hidden below it (`.wideOnly`). The wide layout is unchanged.

- **Lists become rows:** the main fact in bold, one line of detail, the status tag on the right. The whole row opens the record. Only a pack has a "…" menu on a phone, under its status: it moves the pack up or down.
- **Filters** are one row that scrolls sideways and fades out on the right: status first, a thin divider, then the world (`ChipRow`, `FilterChips first`).
- **Ülevaade:** what needs attention, then a money strip (today, this month) with a line of counts (users, published packs, drafts), three tiles (Uus pakk, Uus artikkel, Uus kood), then the latest orders. The head's buttons and stat cards are wide-only.
- **Pakid:** each row has the cover thumb, the title, a facts line (world, cards or scenarios, price), three translation meters (`Meters`: ET, EN, RU; how many cards have their text, from `packs/coverage.ts`) and the status tag.
- **Lehed:** rows like the pack rows: the title, "versioon N, muudetud …", meters for title and text, a tag when a translation is missing.
- **An order or a user opens in a sheet** over the list, with the actions at the bottom of the sheet.
- **Pack editor** (`EditorPhone`): under the top bar the status tag (a tap opens publish or hide) and one line of facts, then one switch Kaardid (Stsenaariumid) / Tekstid / Seaded. "Eelvaade", "Poe leht" and publish or hide are in the top bar's "…".
  - **Kaardid:** one language at a time (ET / EN / RU, a dot on a language some card misses; no "Kõik" under 900px). Each card is a block: grip, number, level, "EN ✓" / "RU puudub", and its text in the chosen language (when it is missing, "… tõlge puudub" and the Estonian text). A tap opens the card's sheet.
  - **The card sheet:** the head says "Kaart N" and the save state in words ("Salvestatud"); the level 1–5 with its word; Eesti, Inglise and Vene fields under each other, a missing translation marked on its label. At the bottom: Kustuta (with undo), previous and next card, Valmis. Every field saves itself.
  - **`CardComposer`** stays above the keyboard (position it with `visualViewport`): the level button on the left, the text field, "Lisa" on the right. Enter on the keyboard also adds the card. After adding, the field stays focused for the next one.
  - **Tekstid:** the pack's texts with one language switch.
  - **Seaded:** full-width panels Müük, Intensiivsus, Välimus, Tüüp, Aadress, and "Kustuta pakk" last.
  - A card moves by its grip, a 44px button of its own: the block follows the finger, the others step aside, and near the top or bottom of the screen the page scrolls along. It is saved on release, like a drag on a computer (`block-drag.ts`). The arrow keys on the grip move it one place. The grip is not shown while "Tõlge puudu" is on.
- **Article, legal page and scenario editors:** one language switch (Eesti / Inglise / Vene, a dot on a language that misses a text Estonian has) that sticks under the top bar; the fields have no tabs of their own. Above a body text, the text tools (17.12): one bar of the icons every text editor uses, in groups (H | B I | list, quote | link), 36 px with a mouse and 44 px on touch, so they fit one row at 375 px; each keeps its name ("Vahepealkiri", "Paks kiri", ...) for a screen reader and a mouse's tip, and a tap shows the name for a moment beside the bar (on a phone, on the label's line), so the icons are learnt by using them. H, the list and the quote turn the lines into a subheading, a list or a quote and back; B and I mark the selected words (or the word at the cursor); the link asks for an address in the same row. They write the plain format's few marks for the owner (`components/content/parse-body.ts`), and the browser's undo still works. Beside the text, from 1000 px of editor width, a live preview shows the title, intro and text as the reader sees them, on black, in the language last typed in; on a narrower screen it folds under the fields behind "Näita eelvaadet". The article's status tag and facts sit under the top bar; "Vaata", "Seaded" and publish or hide are in the "…".
- Touch targets are 44px or more, on a tablet too (any coarse pointer). No table scrolls sideways: a long name or an e-mail in a list takes two lines and is never cut, on any screen.
- The pack's long note on how it works in play is folded behind "Kuidas see pakk mängus töötab".

## 8. Publishing

- **`PublishDialog`** lists what was checked:
  - **Must hold** (the button stays disabled otherwise): an Estonian title, a valid address, at least one card or scenario, Estonian text on every card.
  - **Warnings** (publishing is still allowed): no cover image ("Poes näidatakse maailma värvi."), missing English or Russian text, with counts ("Neile näidatakse eesti teksti.").
- **`UnpublishDialog`** asks who keeps seeing the pack: "Arhiveeri" (hidden in the store, buyers keep it) or "Tee mustandiks" (hidden from everyone).
- These checks are new. Today the server only checks the fields.

## 9. Messages

| Case | Text |
|---|---|
| Address taken | "See aadress on juba kasutusel. Vali teine." |
| Bad price | "Kirjuta hind numbritega, näiteks 6,90." |
| Kind cannot change | "Tüüpi ei saa muuta: pakis on 8 kaarti tüübist Küsimus." |
| Estonian text missing | "Eesti tekst on kohustuslik." |
| Dates in the wrong order | "Lõpp peab olema pärast algust." |
| Code format | "Kood: 3–32 märki, ainult A–Z, 0–9, _ ja -." |
| Save failed | "Ei salvestunud. Proovi uuesti" |
| No cards yet | "Selles pakis pole veel kaarte" / "Kirjuta esimene kaart allolevale reale ja vajuta Enter. Või kleebi terve nimekiri korraga." |
| No orders yet | "Tellimusi veel pole" / "Kui keegi ostab paki, ilmub tellimus siia." |
| Delete a pack | "Kustutada pakk „Julge veidi“?" / "Kustuvad ka selle 6 kaarti. Seda ei saa tagasi võtta." |
| Refund | "Märkida tellimus tagastatuks?" / "… kaotab ligipääsu pakile STARTER. Raha (8,42 €) tagasta ise Montonios." |
| Revoke | "Võtta pakk kontolt ära?" / "… ei näe enam pakki „Pärast pimedat“. Tellimus jääb alles. Paki saab hiljem tagasi anda." |
| Delete an account | "Kustutada konto jäädavalt?" / "Kustuvad konto, selle pakid, lemmikud ja mängujärg. Tellimused jäävad alles ilma kontota." / "Kirjuta kinnituseks konto e-post" |

## 10. Components

| Component | What it is |
|---|---|
| `AdminShell`, `SideNav`, `TopBar`, `PhoneTabs`, `MoreSheet` | The frame around every screen |
| `SaveStatus`, `OfflineBanner` | The one save indicator and its offline banner |
| `AutosaveProvider`, `useAutosaveField` | The queue: optimistic value, debounce, retries, offline storage |
| `CommandSearch` | Search everywhere |
| `Field`, `LockedField` | An input with the states in 2.6 |
| `I18nTrio`, `PairedFields`, `LangSwitch`, `LangMeter` | Texts in three languages |
| `CardTable`, `CardRow`, `CardCell`, `NewCardRow`, `LevelButton` | The card editor |
| `CardComposer` | The phone's card input above the keyboard |
| `BulkPasteDialog` | Bulk add and bulk translate |
| `Inspector`, `CoverUpload`, `PlayerPreview` | The right column of an editor |
| `StatusButton`, `PublishDialog`, `UnpublishDialog`, `KindPicker` | Status changes and pack creation |
| `ConfirmDialog`, `TypedConfirmDialog`, `UndoToast` | Destructive actions |
| `EditableTable`, `NewRow`, `RowDetail`, `FilterChips`, `StatusTag`, `EmptyState` | Lists |

## 11. What the code needs

- **A per-field save action** per record type, replacing whole-form saves for existing records. It validates one field and returns the stored value.
- **Draft creation actions** for pack (with kind), scenario and article, and the cleanup of empty drafts.
- **Card actions:** create from one cell, update one cell, move to a position (not only swap with a neighbour), duplicate, change type, delete.
- **A reorder action** that takes a new position, for packs, cards, scenarios and steps.
- **Publish checks** on the server, returning the list the dialog shows.
- **Search endpoints** for `CommandSearch`, orders and users.
- **Dashboard figures:** sales today and per day for 14 days, new users this week, the "Vajab tähelepanu" items.
- **A migration** for the legal draft (`pages.draft_title`, `pages.draft_body`), if that part is taken.
- **Client:** the autosave queue with `localStorage`, drag and drop, `visualViewport` handling for the composer.

## 12. Checked and not checked

- All 19 frames were rendered in a desktop Chromium browser from static copies. Nothing overflows its frame, and every colour pair above was measured.
- The frames are still images of states. The autosave queue, drag and drop, the composer above a real keyboard and the offline flow have not been tried anywhere.
- Not checked on a phone or in Safari.

**Built (November 2026).** Most of the above is in the app. Differences and gaps:

- On a phone an order or a user opens in a sheet over the list; its buttons stay at the sheet's bottom.
- "Kustuta pakk" is disabled with its reason when the pack has orders. A creator can be deleted until an order has come through them (pending and refunded orders count too); their codes stay, without a creator.
- Changes an autosave form could not send are kept on the device for 14 days. While the page is open they are sent again by themselves; when it is opened anew they are offered back ("Taasta ja salvesta"), since the record may have changed elsewhere meanwhile. What was typed since then stays. The card table does the same for its cards, leaving out what the server already has, and the phone's card composer keeps its text. Leaving the page relies on the browser's own warning (no "Jää siia / Lahku" dialog); a change on its way out goes on being sent.
- Signed out in another window: the status says so with a link to sign in, the text stays, and it is saved after signing in.
- A refused field is named by the status; "Näita" goes to it, also when it is in another language or a folded part.
- A new card gets its id in the browser, so an answer that is lost never makes the card twice. A move that fails puts back only that card.
- On a phone the pack editor is one page (no "Kaardid / Andmed" switch); the card composer shows while the cards are on screen. Swipe to delete is not built (the card sheet has Delete, with undo); cards move by dragging their grip.
- Search everywhere looks in card text and in scenarios (all their texts).
- Tried in Chromium at 375, 800, 1024 and 1200 px, with the keyboard simulated. Not yet tried on a real phone keyboard (iOS Safari, Android Chrome), which is where the composer's `visualViewport` placement matters.
- The Estonian texts are new where today's admin has no equivalent. Maria should read them once.
