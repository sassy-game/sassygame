# Direction F: Quiet red

A sixth design direction, drawn on the design canvas on 15.12.2026 from the owner's own brief and reference photos. It is calmer than A to E: Apple-like dark, one red, white type, lots of air. The photos carry the mood; the interface stays out of their way. Since 15.12.2026 F is the direction the app's public screens follow (the owner approved it as drawn); the mapping below is what was built. Direction A ([README.md](README.md)) stays on the canvas for reference, and its rules not named here still apply. The admin keeps its own design ([admin.md](admin.md)).

- **On the canvas** as the page "F: Quiet red (Vera)": 14 frames (13 phone, 1 desktop board with the tokens, the photos and the parts).
- **In the app at `/design`** as option F, "Vera": 10 phone screens and the tokens board, linked to each other like the app. The copy is in Estonian.
- **Sources:** the frames and photos are built from `materials/design-f/` (private). The built pages, photos included, are in `app/public/design/vera/`: the owner agreed on 15.12.2026 that her photos may be in the repository.
- **Checked:** every F screen at 390 x 844 px and the overview at 1600 px in a desktop browser on 15.12.2026: links, sticky tab bar, all photos load, no script errors. Not seen on a real phone.

## The idea

- **True black and one red.** No gradients of many colours, no glow on every edge. Red is for the one action on a screen, tags and a soft light in the photos.
- **Photos first.** Couples, hands, skin, silk, rope, fruit and glasses, never explicit. One grade on every photo, "quiet red": reds and skin stay as they are, every other colour is taken almost to grey, orange and yellow lean to red, shadows go wine and deep, with a soft vignette. Black-and-white photos stay black and white. A dark fade at the bottom keeps the type readable.
- **Photos used (15.12.2026, fourth pass):** 18 photos generated for SASSYGAME, all with the quiet red grade. The flat red duotone of the third pass was dropped after the owner's feedback. Ten games in the store, a "New games" row on Home, a photo behind "this or that" and the questions player, the blindfold photo under the surprise card. The owner's own references are on the tokens board only.
- **Big, calm type.** Onest for everything; Oswald in capitals only for pack titles on photo cards.
- **Familiar parts.** Grouped lists, segmented controls, a bottom tab bar with blur, sheets from the bottom: the parts people know from their phone.

## Tokens

| Token | Value | Use |
|---|---|---|
| Black | `#000000` | Ground |
| Surface 1 / 2 / 3 | `#141415` / `#1C1C1E` / `#2C2C2E` | Grouped lists, sheets, pressed states |
| Text | `#FFFFFF`, 76 % and 60 % white | Main, secondary and quiet text |
| Red | `#C8102E` | Main action fill, tags |
| Red high | `#E0162F` | The flame in the logo |
| Red ink | `#FF4D5E` | Red as text or thin lines on black |
| Wine | `#3A020C` | Shadows in the photo grade |

- **Type:** Onest 300 to 700. Headline 40/500, section 28/500, card title 20/600, body 16/400. Pack titles in Oswald 600, capitals, on photos only.
- **Radius:** 26 px photo cards, 18 px grouped lists, pills for buttons and chips.
- **Buttons:** 54 px high; red, white, glass and text versions. Every touch target is at least 44 px.

## Screens

Welcome and age, Home with the three worlds (Questions, Challenges, Game Room), Store, a world page (Questions with three depths), a pack page, the questions player, "this or that" with the pass-the-phone line, the surprise card with a timer, the Game Room with its stop word and scenarios, one scenario step with a Stop button, and the comment tool in three states.

## The comment button

Every design review page (all six options and the overview) has a white "Kommentaar" pill at the bottom right. It opens a sheet: Meeldib / Ei meeldi / Muuda, "Märgi koht lehel" to point at a place on the screen, a text field and a name field (remembered in the browser). The comment goes to the team's Telegram through the app's route `/api/design-feedback`, with the option, the screen, the device and a link that opens the page with the place marked. The same button is on the real site and the admin while the site is in review (behind the staging passphrase), so comments can point at the finished screens too; the message says "Osa: Sait" or "Osa: Haldus". On a phone it is a round speech bubble without the word. How it is built: `design-options/README.md`, "The comment button".

## Moving the app to F: the mapping

Plan for the app's own public screens (not `/admin`, not `/design`), written before the build on 15.12.2026. Direction A's rules in [README.md](README.md) that are not named here stay: 44 px touch targets, 52 px inputs with 17 px text, labels above fields, one primary action per screen, reduced motion.

### Tokens (`app/src/app/globals.css`)

The token names say what they are in F. The admin maps the same names onto its own colours (`.desk` in `app/src/components/admin/admin.module.css`), so that bridge is renamed in the same change and the admin looks the same as before.

| A token | F token | F value | Note |
|---|---|---|---|
| `--velvet` | `--black` | `#000000` | Ground. `themeColor` becomes `#000`. |
| `--plum` / `--plum-2` / `--plum-3` | `--surface` / `--surface-2` / `--surface-3` | `#141415` / `#1C1C1E` / `#2C2C2E` | Grouped lists and rows / sheets, segment track / pressed and selected. |
| `--bone` / `--muted` / `--faint` | `--text` / `--text-2` / `--text-3` | `#FFFFFF` / 76 % / 60 % white | 60 % white on black is 7.4:1, so the smallest text stays readable. |
| `--line` | `--line` | 14 % white | Dividers only. |
| `--line-2` | `--line-2` | 42 % white | Borders that must be seen (inputs, ghost buttons): 3.9:1 on black. |
| `--crimson` / `--crimson-hi` / `--crimson-ink` | `--red` / `--red-hi` / `--red-ink` | `#C8102E` / `#E0162F` / `#FF4D5E` | Fills / the flame / red as text and thin lines. |
| none | `--wine` | `#3A020C` | Empty photo slot, behind a photo while it loads. |
| `--rose` (focus) | `--focus` | `#FFFFFF` | Focus ring and focused input border. The admin maps it to its iris. |
| `--rose`, `--lavender` (worlds) | none | | One red: the worlds no longer have colours of their own. `--accent` is `--red`, `--accent-ink` is `--red-ink`, `--on-accent` is white, on every world. |
| `--error`, `--ok`, `--warn` | same | same | |
| `--font-display` (Yeseva One) | `--font-title` (Oswald 600) | | Only for pack and world titles set in capitals on photos. Every heading is Onest 500. Yeseva One is no longer loaded. |
| `--r-sm` / `--r-md` / `--r-card` / `--r-lg` | same names | 14 / 20 / 26 / 30 px | Inputs / grouped lists and tiles / photo cards / sheets and the card in play. |
| none | `--glow` | red 17 % into wine 34 % into nothing | A soft red light behind a section on the black pages (19.12, Maria's note: "kumad"). Put `sg-glow` on the section, `data-glow="right"` to move it to the right; it sits behind the content and never makes the page wider (`.sg-main` clips sideways). Alternate left and right down a page. |
| none | `--red-lit` | the red lit from inside, from the top, into wine | A deed card, the bundle's offer in the store and the top of the bundle's choice (25.12). |

- **Type:** h1 40/1.08 Onest 500 at -0.028em (`clamp` down to 34 px on a 320 px phone), h2 28/500, h3 20/600, lead 17, body 16, small 13. Pack titles on photos: Oswald 600 in capitals, 40 to 62 px. Kickers in spaced capitals stay at 12 px: A's rule "no text under 12 px" is kept, so F's 10 and 11 px labels become 12.
- **Buttons (`.sg-btn`):** pill, 54 px high by default, 17 px semibold; `--sm` stays 44 px for rows. `--primary` is the red fill. New `--white` (white fill, black text: the main action on a photo or in play) and `--glass` (13 % white with blur, beside a white or red one). `--ghost` keeps a `--line-2` border, `--quiet` is `--surface-2`, `--text` loses the underline.

### Components

| Component | Change |
|---|---|
| `Logo` | F wordmark: red flame S, "**sassy**" bold and "game" light. |
| New `FlameIntro` (19.12; since 30.12 half as big, 66 px, only the flame) | The first page of a visit opens on black: a red line draws the S, it fills from the bottom and flickers, steps aside as the name comes out from behind it, then flies into the top bar's logo as the page shows (2.3 s; the flight measures the top bar's logo, so it lands on it exactly). Once per visit (a tab), not on top of the age question, a tap skips it. Less motion: the logo shows and fades in about 1 s. A small script in `<body>` decides before the first paint, so the page never shows first. |
| `SiteHeader` (phone) | Black at 78 % with blur, no border, 64 px; the menu button is a 48 px ring. |
| `SubBar` | Transparent over the page's photo, round 48 px glass buttons (back, heart). Pack, world and Game Room pages use it on a phone. |
| `TabBar` | F's bar: blur on 78 % black, white for the current tab and 60 % for the others, no red bar above. Labels 12 px. |
| `AgeGate` | Full screen: the photo (`mask`), the flame, the tagline in spaced capitals, red "I'm 18+" and a text button. Same texts and cookie. |
| New `PhotoCard` | F's photo card: one photo, a dark fade, kicker, title in Oswald, a line under it, glass chips bottom left, white round arrow bottom right, optional red tag ("New", "Popular"). Replaces `PackCard` and the world cards. On Home (`xl`) it is tall, and on a phone a wide band: the words at the foot on the left, no chips. |
| New `EdgeLight` (27.12, the owner's choice) | A small white light that travels along the edge of a black card, once round in 7 s: every question and choice in play and the top card of a pack page's deck. The red deed cards have none, so they stay the ones that glow. Less motion: the light rests at the top left corner. |
| New `PackTile` | Photo tile, 200 px, title on the photo, world and price under it. The store grid (two columns) and the Home row. |
| New `PackPhoto` | Which photo a pack shows: its own cover from the admin (`coverKey`) when it has one, else one of the generated photos (fixed for the demo packs, picked by slug for the rest). |
| `PackItem` (row) | Grouped-list row: 60 px photo thumb, title, line, price chip (My games, Game Room scenarios). `MiniDeck` goes. |
| Store filter (19.12) | On a world's shelf or "every pack": "Kui vürtsikalt?" with Kõik and the spice steps (the pips and the word, as on a pack), one step at a time, then Tasuta after a line. Only the steps that have packs there are offered, so no step leads to nothing; the count says "2 pakki 4-st" and "Näita kõiki" clears it. Filled chips, the chosen one white with red pips. |
| New `Rail` (19.12) | A row of cards that moves on by itself every 5 s and starts again from the first (the store's best sellers). It stops while a finger or the mouse is on it or a card has the focus, and for good with the pause button; swipe on a phone, arrows on a computer; dots under it. Less motion: it never moves by itself (no pause button, no "moves on its own" hint). |
| `Sheet` | `--surface-2`, 30 px top corners, F grab handle. |
| Players | Ground: the pack's photo, dimmed. Questions: a glass card in the admin's order. Challenges (every pack of that world, 16.12): one shuffled deck, turn by turn ("Kord: Anna"), each card for whoever's turn it is: a question on glass ("Vastatud"), a choice on solid `--surface` with two options to pick ("Valitud"), a surprise closed on black with the flame ("Puuduta, et avada", only the player whose turn it is looks) that opens as a photo card (the "task" photo from Pildid) with a red-ink frame ("Tehtud"). "Järgmisena: Marko" under the buttons. Top bar: glass close button, count in the middle, a 3 px white progress line. Buttons: glass Skip beside a white main button. |
| GAME ROOM | The pack page shows no deck (a scenario has no cards). "Mängi" first asks (30.12): the red-lit box "Iga mäng on vabatahtlik" from Home, "Jah, läheme edasi" and "Tagasi". Then the collection: hero photo, scenarios as a grouped list with thumbs; a pack with one scenario opens it at once. Scenario: dimmed photo, the story in a glass box as tall as its text, what you need, the rules and how long it takes; "Alustame" opens a page of the same look: the photo, a dark see-through panel, the title in `--red-ink`, one plain text in white, "Tagasi" and "Lõpeta" (Maria, 26.12: no step cards, no timer). The end: the stars, then the next scenario. |
| New `RateGame` (19.12) | Stars on the last card (the owner's note; canvas page b3, option A): under the end text, a line, "Kuidas mäng meeldis?", five 50 px stars in `--text-3` outline and "Puudutage tärni". A tap lights the stars up to it in `--red-hi` with a soft red glow, one after another, saves at once and says "Aitäh! Teie hinnang: 4 / 5"; a new tap replaces it. Only after the whole deck (a preview's locked end card has none) and on a finished scenario. The admin sees "★ 4,6 (12)" in the pack list and the scenario table, and "Mängijate hinnang" (the average, how many, how the stars spread) in the pack editor. A few words after the stars (19.12, canvas b3, 7 to 10): under the thanks, a quiet 44 px text button with a pen, "Lisa paar sõna (kui soovite)", opens the phone `Sheet` with the player's stars, a `.sg-textarea` (500 characters, a counter), "Seda loeb ainult SASSYGAME. Palun ärge kirjutage nimesid ega kontakte.", "Saada" (white) and "Loobu" (text). Once sent the card says "Kommentaar saadetud." and "Muuda" opens the same words again. The admin reads them under "Mida mängijad kirjutasid" in the pack editor, newest first, with the stars (in ink), the day and whether the player had an account; never on the site. |
| New `EmojiText` (19.12) | Emoji in the owner's texts (cards, scenarios, pack names and descriptions, journal, legal pages) are Noto's pictures (`public/emoji`), 1.2 em in the line, so they look the same on an iPhone, an Android phone and a computer (the owner asked for one look; a web font cannot do it, Safari cannot draw Noto's colour font). An emoji newer than the set, and flags, show the device's own. The site's own words use no emoji. |

### Screens with photos

| Screen | Photo |
|---|---|
| Home | The first screen is slides since 19.12 (the owner's note): the main message, the three worlds (the Game Room under its red light), then up to three packs marked Esile tõstetud (not the free starter the first slide already offers). A new one every 6 s with a slow zoom and a 0.7 s cross-fade; the bars under the words show which one and how long (on a computer with their names); a tap on a bar jumps there, a swipe or the arrows move by one, the pause button stops it, and it stands still while scrolled away. Less motion: a plain fade, no zoom. Each slide is laid out as the one photo before it (18.12, like a world page's top; it replaced the collage of three photos and the tilted game card of 17.12). It runs up under the top bar, which is see-through over it on every screen and turns solid once the words scroll up to it. On a phone it fills the screen; on a tablet on its end it shows whole at the right edge; on a computer it fills the whole first screen, centred, like a world page (18.12), in a wide (16:9) version of the photo: a sharper 1920 x 1080 picture of the same kiss, faces centred, the red light behind them (18.12). The words and the main button sit lower left. Then "Kolm maailma": three tall world cards (up to 720 px at full HD), on a phone three wide bands of 196 px that show together on one screen (27.12); "Continue where you left off"; packs as tiles with the title and the short description on the photo; "Kellele mäng sobib?" (23.12, it took the place of how it works, which stays on the world pages): four big names, one open at a time with its photo, a line or two and a link to a pack to start with, on a computer the photo at the right; the owner edits the words and packs in admin, Lehed, and the photos in Pildid; the journal; the consent note. |
| Store | Since 19.12 (the owner's note: it felt muddled) by worlds. The gift card is a red button beside the title (27.12, it was a row at the end). The front: "Enim ostetud", the packs sold most in the last 30 days, as tall photo cards in a `Rail` (before there are sales: the packs marked Esile tõstetud, then the others in the store's order); then "Maailmad": Küsimused, Väljakutsed, Mängutuba and Kõik pakid, as rows on a phone (the name and the pack count on the left, the world's photo melting in from the right; Kõik pakid shows three covers fanned) and four tall cards from 900 px. A world opens its shelf (`/store?world=games`): the world's photo melting into the page, its name, then the spice filter and its packs; "every pack" (`?world=all`) has no photo and shows each pack's world over its title. Tiles: the price as a chip on the photo (red when free), the spice pips and word under it; four a row from 1200 px. |
| World pages | Full-bleed photo at the top whose foot turns see-through (19.12: a mask, not a black cover, so the Mängutuba photo no longer ends on a line), kicker, the world's name in Oswald (a size smaller since 19.12: 46 px on a phone, 64 px on a computer), the world's intro; its packs as photo cards over a soft red glow. Mängutuba: the photo under red light (multiply) and a wine glow behind the words. From 900 px the photo runs up under the top bar (17.12): the bar is see-through there with a soft dark shade (`--fade-top`), turns black when pointed at or tabbed into, and is the usual bar again once the world's name scrolls up to it (`UnderBar`). |
| Pack page | In the order of option B since 19.12 (Maria's note). Full-bleed photo fading into the page; over its foot the world, the title once in Oswald, the tagline and one line of facts (intensity pips and word, what it suits, card count); then "Buy for 6,90 €" and "Try 2 cards for free" (stacked full width on a phone, in a row on a computer), "Buy once. It stays on your account.", the description and the deck (the free preview) in a glow. On a phone a bar with the price and the main button slides up only once those buttons have scrolled away. |
| Players and GAME ROOM | See above. |

**My games (23.12):** every game in progress comes first, the latest one big, each with how much is played, how much is left and a red line; from a tablet up they are photo cards side by side. The list under them says the same for every pack: in progress, played through (a tick) or not started. A card counts as played once the next one is on the table (`domain/play/progress.ts`). Since 30.12 the list stands under the names of the three worlds, in their order; a world with no pack is left out.

**Links in a letter and the installed app (30.12):** an iPhone opens every link of a letter in the browser, never in the app on the home screen, and the two have their own sign-in. So a sign-in asked for from the app gets a letter with the code alone, and the page says to type it there. The other letters keep their buttons: what someone buys or gets in the browser is on their account, so it is in the app too.

**A game on a computer (30.12):** the site's top bar stays over it from 900 px, so the players count their height without it (`--above` in `play.module.css`); the buttons under the card are always in sight. A scenario's story and its text are in the page's own size and weight, like the setup and the rules.

**The red card's name (30.12):** "Üllatuskaart" (Surprise card, Карта-сюрприз) wherever a player or the admin reads it; it was "Teokaart". The code still calls it a deed card.

**The phone's status bar (30.12):** as an installed app on an iPhone the page starts under the clock. `--safe-top` (`globals.css`) is that strip's height, 0 in a browser. Every bar at the top edge (site header, `SubBar`, the players' bar, the "Proovi läbi" bar, the admin's) adds it to its height, and `--header-h` includes it. A new bar or a full-screen panel at the top edge must do the same. iOS 26 also lays its own dark blur over the top of an installed app. Two things together keep it off: the status bar is the "default" one (`layout.tsx`; an iPhone reads it only when the app is added to the home screen) and `.sg-top-edge`, a black strip fixed to the top edge, at least 12 px high.

**Kolm maailma (23.12, 25.12):** the three cards overlap, each with a thin white edge. They stand on the store offer's red (`--red-lit`) with its embers; the red runs up under the phone's top bar (`SubBar clear`, see-through until the page scrolls) and fades softly into black where the worlds begin. On a computer it is a card with a round top that fades behind the price; on a low screen the hand and the title are smaller, so the pay button stays in sight. The picked packs' names stand under the title in small white frames, a world still to pick in a dashed one. Someone who has every pack of a world cannot pick three for themselves, so the store's offer stays with "Kingi" alone and a line that says why (30.12).

**The red frame on Home (25.12):** only the packs have it. The photo of "Kellele mäng sobib?" and the note "Iga mäng on vabatahtlik" have a quiet white hairline (`--line`), the blog's photos no line, so the last blocks do not all look the same.

Not on this list, so they only get the new tokens, buttons and fields: sign-in, checkout, My games, account, journal, install guide, legal pages, 404.

**Photos (16.12):** the owner's own photos come first: they are what a visitor sees before anything else (Home, the three worlds). The generated photos are for packs, scenarios and play. All are WebP in `app/public/photos/` (1000 px and 480 px wide); pages ask for the size they need. Text is never part of a photo: our words go on top. A stock photo with a watermark is not used.

**The owner picks the photos herself:** admin, Pildid (`/admin/photos`). Every place that is not a pack's or a scenario's own cover has one: the Home photo, the three worlds, the age screen, the surprise card in play. For each: upload her own, choose one of ours, or back to the default (`PLACE_DEFAULT` in `components/photo/photos.ts`). It saves itself, like every admin edit. A pack's and a scenario's photo is its cover, on its own admin page.

**Full HD:** from 1440 px the content is up to 1600 px wide (`--page`), the header too.

**World names:** the owner's brief names the worlds Küsimused, Väljakutsed and Mängutuba. Today every language says QUESTIONS, GAMES and GAME ROOM. Proposed: ET Küsimused / Väljakutsed / Mängutuba, EN Questions / Challenges / Game Room, RU Вопросы / Вызовы / Игровая комната.

**A pack's own accent colour** (set in the admin) is no longer shown on the public screens, because F has one red. It stays in the database and the admin.
