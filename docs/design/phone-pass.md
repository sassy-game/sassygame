# Phone pass (30.11.2026)

A review of the built app on a phone, and the redesign that answers it. The frames are on two canvas pages: "Phone pass: public pages" and "Phone pass: admin". The game player screens are not part of this pass.

- **Reviewed:** the local build of `main` on 30.11.2026, at 360 x 780 px (a common Android size) and 390 x 844 px, in a desktop browser.
- **Drawn with:** the tokens the app already has. No token changes. Public frames use direction A; admin frames use the night theme of the desk.
- **Class names** on the canvas (`px-*`, `pa-*`, file `px.css`) are for the canvas only. In the app, use CSS modules and the existing building blocks.

## 1. The bug behind the cut-off bottom bar

This is the cause of the screenshots where the tab bar labels are cut or missing.

- At 360 px, signed out, the header does not fit: logo 125 px, language select 130 px, "Sign in" button 77 px, plus gaps. Its content ends at x = 380.
- The document becomes 380 px wide (`scrollWidth` 380 against a 360 px screen). The page can now slide sideways.
- The tab bar is `position: fixed`. It is laid out against the wider layout viewport (380 x 824), so its bottom edge is 44 px below the visible screen. The labels are the part that falls off.
- The age gate card sits off centre for the same reason.
- Signed in, the "Sign in" button is gone and the header fits. That is why the bug shows only to visitors.
- Russian is worst ("Войти" is the widest of the three), Estonian next ("Logi sisse" wraps to two lines).

The fix is the new header in section 2. Add this guard as well, so that one wide child can never widen the page again:

```css
/* site-header.module.css */
.inner > * { min-width: 0; }
```

## 2. Public pages

### Header, under 900 px

| | Now | New (frames 1 to 3) |
|---|---|---|
| Content | Logo, language select, Sign in | Logo, language button, menu button |
| Language | Native select, 130 x 40 px, "RU · Русский" | Button with the language's flag and a small arrow, 44 px tall (18.12; it had a globe and the code). Opens a sheet with the flags. |
| Sign in | Button in the header | The fourth tab (see Tab bar) |
| Worlds, Journal | Not reachable from the header | In the menu sheet |
| Width needed | 380 px | 261 px, so it fits a 320 px phone in every language |

- **Language sheet (frame 2):** one row per language, each in its own name, with the name in the current language under it. Rows are 62 px. Choosing a row reloads the same page in that language.
- **Menu sheet (frame 3):** three world tiles, then The Sassy Journal and Add to home screen, then the three legal pages, then the consent sentence and the copyright line.
- **Closing a sheet:** a tap on the dimmed page, the phone's back gesture, or a finger pulling the sheet down from anywhere on it while it is at its top (18.12). Let go far enough down or with a flick and it closes; otherwise it slides back up.
- **Footer:** hidden under 900 px. Everything it held is in the menu sheet. It stays as it is on desktop. Today it takes about 300 px on every page and its links are 22 px tall.
- **Sub-pages** (pack, article, checkout, legal, install): a back arrow on the left and a short label in the middle, as in frame 7.

### Tab bar

- The fourth tab says "Sign in" (`nav.signIn`) and opens the sign-in page while signed out. Signed in, it says "Account".
- Bottom padding: `max(env(safe-area-inset-bottom), 8px)`. Labels stay 12 px.
- Hidden on the pack page (the buy bar takes its place), on checkout and in the players.

### Sign in (frame 1: 360 px, Russian)

- Title, one sentence, the e-mail field, the consent row, the button, one line for new visitors.
- **Consent row:** the whole row is the label and is at least 48 px tall. The box is drawn (24 px, crimson when ticked) over a real, visually hidden checkbox. Today the native box shows as a grey square on Android.
- **A hand of three card backs** rises from the bottom edge. It is decoration (`aria-hidden`). Hide it when the viewport is under 620 px tall, which is the case with the keyboard open.
- The code step keeps frame 10b of page A.

### Store (frame 6)

| | Now | New |
|---|---|---|
| Before the first pack | About 600 px: three groups of filter chips that wrap | 256 px |
| Filters | World (4), Price (3), Intensity (6), each its own group | World as a segmented control. Under it one row of chips: Free, then Light, Playful, Bold, Hot, Unfiltered. |
| Packs | Two columns of cards; long titles and descriptions are cut | Rows grouped by world: small deck, title, description, intensity, price button |

- The chip row scrolls sideways and fades out on the right edge. Chips are 44 px tall. Several intensity chips can be on at once.
- The price button is 44 px tall. An owned pack shows "Yours" with a tick in its place.
- Keep the filters in the URL, as now, so that Back and shared links work.
- The "Paid" filter is dropped: it is "everything that is not Free". This is my assumption; say so if it is needed.
- A pack marked as featured in the admin shows as the panel above the lists.

### Pack page (frame 7)

- **The deck is the preview.** The top card shows the first free card of the pack. Tap or swipe it for the next one (`previewCount` cards). After the last free card, show a card back with a lock and the number of cards left.
- Under the deck: title, tagline, a group of facts (intensity as five marks plus the words "Bold, level 3 of 5", cards in the pack, best for), then the description.
- **Buy bar:** fixed to the bottom, in place of the tab bar. Left: the price and "Pay once, keep it" (or "Free", or "Yours"). Right: the one primary button (Buy and play, Play, Continue). Since 19.12 the page has its own buttons right under the facts, and the bar slides up only once they have scrolled away.
- **Favourite:** a heart in the top bar (`aria-pressed`). The "Save to favourites" button under the text goes.
- The whole page fits a 390 x 844 px screen in English. Today the cover card is empty and 460 px tall, and the Play button starts at about 960 px.

### My games (frames 4 and 5)

- **Continue panel:** the latest unfinished game: small deck, title, "Card 4 of 10", a progress bar, one primary button. No price chip.
- **One list at a time:** a segmented control, My packs and Favourites, each with its count.
- Rows: small deck, title, one line of state (Played yesterday, Not started yet, Finished), a Play button.
- **Empty (frame 5):** two card backs, "No packs yet", one primary button to the free pack, a text link to the store. Today two empty panels show two identical primary buttons.

### Account (frame 8)

- The language is a segmented control that saves on change. Show "Saved" next to the heading for two seconds (`role="status"`). The Save button goes.
- Purchases are rows that open the receipt.
- Sign out is a full-width ghost button.
- Delete account is a red text button at the very end, under a divider, with its explanation. The confirm step stays as it is.

### Pages without a new frame

World, checkout, journal, article, legal and install keep their layout. With the footer gone under 900 px they lose the dead space under short content. The world page should list its packs with the same rows as the store.

## 3. Admin on a phone

Numbers refer to the frames on "Phone pass: admin".

1. **One title per screen.** Under 900 px, remove the page heading; the top bar already carries it. Today every page says its name twice.
2. **Filters in one row.** Status chips first, a thin divider, then world chips. The row scrolls sideways and fades on the right. Today the chips wrap into two to four rows (Pakid: four). Applies to Pakid, Tellimused, Sooduskoodid and Ajakiri.
3. **One place to start something new.** List pages: a 44 px "+" button at the right end of the top bar. Ülevaade: three equal tiles (Uus pakk, Uus artikkel, Uus kood). The wide "+ Uus …" button beside the heading goes.
4. **Ülevaade (frame 1), in this order:** Vajab tähelepanu, the money strip (today and this month, one line of counts under them), the three tiles, the latest orders. Today the four number tiles come first and push the items that need work off the first screen.
5. **Pakid (frame 2):** a row is the thumbnail, the title, one line of facts, the three translation meters and the status tag. The whole row opens the pack. No "…" button per row on a phone.
6. **Pakk (frame 3):** under the top bar, the status tag (tap it to publish or hide) and one line of facts. Then one switch: Kaardid, Tekstid, Seaded. "Eelvaade" and "Peida poest" move into the "…" menu of the top bar.
7. **Cards (frame 3):** one language at a time: ET, EN, RU, with a dot on a language that has a missing translation. Do not offer "Kõik" under 900 px. Today it puts three columns into 360 px and breaks words letter by letter. A card is one block: grip, number, level, "EN ✓", "RU puudub", the text. Tapping the block opens the card.
8. **One card (frame 4):** a sheet with the level (1 to 5, with its word), then Eesti, Inglise and Vene as three fields under each other. A missing translation is marked on its label. The sheet head says "Salvestatud" in words. At the bottom: Kustuta, previous and next card, Valmis.
9. **Seaded (frame 7):** a full-width view of the pack with panels Müük, Intensiivsus, Välimus and Aadress, and "Kustuta pakk" at the very end. It replaces the side panel under 900 px.
10. **Artikkel (frame 8):** one language switch for the whole form, under the top bar. Remove the ET, EN, RU tabs from each field under 900 px. Formatting buttons sit above the text field.
11. **Veel (frame 5):** the sheet lies over the tab bar. Give it `padding-bottom: calc(16px + env(safe-area-inset-bottom))`. Today its last rows are hidden behind the tab bar. Rows are 52 px.
12. **Lehed (frame 6):** rows like the pack rows. Today the table cells run together as one line of text.
13. **Editors hide the tab bar** (pack, article, legal page). The bottom edge belongs to the keyboard and to the card composer.

The autosave rules in `CLAUDE.md` do not change: every field in these frames saves itself, and the address field saves when the focus leaves it.

## 4. Motion

All of it is skipped when the device asks for less motion, except fades of 150 ms or less.

| What | When | How |
|---|---|---|
| Sheets (language, menu, card, Veel) | Opening | Up by 28 px, 450 to 500 ms, `--ease`. The scrim fades in 200 ms. |
| Sheets | Closing | 200 ms. |
| Hand of cards on sign in | Once, on load | Rises 56 px and fans to 17 degrees, 900 ms, 80 ms between cards. |
| Deck on the pack page | Once, on load | The two back cards fan to 11 degrees, 900 ms. |
| Top card of the deck | At rest | Floats 5 px, a 6 s loop. |
| Preview card | Tap or swipe | The card leaves in 300 ms and the next one rises. Keep the Next action reachable without a gesture: a tap is enough. |

## 5. Checks before this counts as done

- At 320, 360 and 390 px wide, signed out and signed in, in et, en and ru: `document.documentElement.scrollWidth === window.innerWidth` on every page.
- On Android Chrome the tab bar labels are fully visible with the address bar shown and with it hidden.
- Every control is at least 44 px tall and wide.
- The store shows its first pack without scrolling at 360 x 780 px.
- The pack page shows the price and the primary button without scrolling.

## 6. How the frames were checked

- Each frame was rendered from a static copy in a desktop browser at its own size. Content fits its frame and nothing is cut.
- Not checked: a real phone, Safari, the animations in motion (only their end states).
