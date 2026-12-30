# SASSYGAME screen design

**Design canvas:** a private Claude artifact. Its link is in the private handover notes, not in this repository. Do not post it anywhere public.

The canvas holds six directions. The app's public screens follow direction F, "Quiet red" ([direction-f.md](direction-f.md), from 15.12.2026). This file describes direction A, the velvet card table, which the app followed before F: its general rules (touch targets, fields, one primary action, motion) still apply where F does not say otherwise. Direction B, "Low light", is an alternative on two more canvas pages; it is described in [direction-b.md](direction-b.md).

Three more directions came in on 02.12.2026 as working prototypes: C, "Your turn. My turn." ([direction-c.md](direction-c.md)), D, "Lacquer and light" ([direction-d.md](direction-d.md)), and E, "Closer, after dark." ([direction-e.md](direction-e.md)), a dark look on the prototype of C. Each has one canvas page ("C: ...", "D: ..." and "E: ...") of stills taken from its prototype; the prototype stays the reference for motion. On 15.12.2026 a sixth, F, "Quiet red" ([direction-f.md](direction-f.md)), was drawn on the canvas from the owner's brief: calm, Apple-like dark, one red. All six can be compared at `/design` in the app (static review pages built from `design-options/`, behind the staging passphrase). None of B to F is implemented in the app's own screens.

The admin has its own redesign on the canvas pages "Admin: desktop" and "Admin: phone"; its interaction spec is [admin.md](admin.md). It replaces the admin frame of direction A.

A review of the built app on a phone, with redesigned frames for the public pages and the admin, is on the canvas pages "Phone pass: public pages" and "Phone pass: admin". The findings and the build list are in [phone-pass.md](phone-pass.md).

Direction A has three pages, named "A: ..." on the canvas:

- **phone**: 390 px frames in seven rows.
  1. Age gate, home, world page, pack detail.
  2. The card player, one frame per pack kind. This or that gets four frames: pick, pass the phone, reveal and a surprise card.
  3. GAME ROOM intro and play.
  4. Store, checkout, My games, account.
  5. Sign-in, code, install guide.
  6. Journal list and article.
  7. Estonian home and Russian pack detail, as text-length proof.
- **desktop**: home, pack detail, and the admin pack editor (Estonian only).
- **system**: tokens, the card, buttons, forms, controls, motion, space and radii.

Three frames are clickable: the questions player cycles through the First Spark cards, the My games tabs switch, and the install guide switches between iPhone and Android.

All copy comes from `app/src/db/seed.ts` and `app/src/i18n/dict/*`. Nothing from `/materials/` is in the canvas.

**How the Estonian texts speak (the owner's choice, 21.12):** to one person, in the "sina" form: *Vali*, *Lisa*, *Loe kaart ette*, *Sinu hinnang*. Plural only where a sentence is about the two of them together: *teile mõlemale*, *teie kahekesi*, *Te pole kunagi kohtunud*. Where neither fits, a form without a person: *Omas tempos*, *Mida vaja läheb*.

## The idea: a velvet card table

- **Ground:** dark velvet.
- **Spotlight:** one blurred pool of light per screen, taken from the moodboard. Put it behind the hero or behind the card in play, never twice on one screen.
- **The card:** the playing card is the one thing people remember. Spend boldness on the card and keep everything else quiet.
- **Fonts:** Yeseva One for display text, card text and world names. Onest for everything else. (Since 20.12: Manrope for everything, Oswald capitals only for titles on photos; see `app/src/app/fonts.ts`.)

## Token changes for `app/src/app/globals.css`

Everything else in `:root` stays as it is.

| Token | Now | Recommended | Why |
|---|---|---|---|
| `--faint` | `#7d6a75` | `#9a8794` | The current value is 3.9:1 on velvet and 3.2:1 on plum-2, which fails AA for text. The new value is 5.8 / 4.9. |
| `--line-2` | none | `#7a5a6e` | Borders of inputs, ghost buttons, checkboxes and code slots need 3:1. `--line` is 1.4:1. Today `.sg-input` uses `--line`. Keep `--line` for dividers. |
| `--crimson-ink` | none | `#f25a70` | Crimson as text or as a thin icon is 3.3:1 on velvet. Use crimson-ink for text and icons; keep `--crimson` for fills (white on crimson is 5.9:1). |
| `--accent-ink` | none | per world | Text-safe accent. It is `--crimson-ink` for GAMES and the accent itself for rose and lavender. Use it for `.sg-chip--accent`, which today sets `color: var(--accent)`, and for any accent text such as `worlds.module.css .cta`. |
| `--plum-3` | none | `#3a2433` | Selected and pressed surfaces: segment, admin nav, quiet button hover. |
| `--error` | none | `#ff8a9b` | Error text and borders at 8.6:1. Crimson text fails. |
| `--r-xs` / `--r-lg` | none | `6px` / `24px` | Admin chips and small radii; bottom sheet. |
| `--gutter` | none | `20px` | Phone side padding. |

```css
:root {
  --plum-3: #3a2433;
  --line-2: #7a5a6e;
  --faint: #9a8794;
  --crimson-ink: #f25a70;
  --error: #ff8a9b;
  --accent-ink: var(--crimson-ink);
  --r-xs: 6px; --r-lg: 24px;
  --gutter: 20px;
}
[data-world="questions"] { --accent: var(--rose);     --accent-ink: var(--rose);        --on-accent: #2a0f1a; }
[data-world="games"]     { --accent: var(--crimson);  --accent-ink: var(--crimson-ink); --on-accent: #fff; }
[data-world="room"]      { --accent: var(--lavender); --accent-ink: var(--lavender);    --on-accent: #1d1530; }
```

If a pack sets its own `--accent`, it must set `--accent-ink` and `--on-accent` with it. Check the pair for 4.5:1 in the admin before saving.

Two size rules:

- **Inputs:** `.sg-input` goes from 48px to 52px tall, with 17px text. Text under 16px makes iOS zoom the page when the field is focused.
- **Smallest text is 12px:** tab labels go from 0.7rem (11.2px) to 12px. No text in the app goes below 12px. That includes `hero.module.css .roomLine`, which can drop to 10px.

## Components

### Playing card (`.sg-card`)

- **Shape:** ratio 5:7 at every size.
- **Sizes:**

  | Use | Width | Radius | Inner frame inset |
  |---|---|---|---|
  | Play | 300 | 22 | 10 |
  | Cover on phone | 216 | 22 | 10 |
  | Cover on desktop | 380 | 22 | 10 |
  | List | 168 | 16 | 7 |
  | Thumb | 44–56 | 8 | 4 |

- **Inner frame:** 1px of accent at 30% opacity. Today it is 22%, which is close to invisible on plum.
- **Corner index:** the card number over the world suit, 13px semibold in `--accent-ink`. It repeats at the bottom right, rotated 180°. The suits are a crescent for QUESTIONS, a diamond for GAMES and a keyhole for GAME ROOM. The SVG paths are in the canvas.
- **Eyebrow:** the depth level or the player, 12px, muted.
- **Card text:** Yeseva One 26/1.24, balanced and centred. It can go down to 21px for long Russian lines and no lower.
- **Back (`--back`):** two diagonal hatches in the accent at 15%, with the S mark in the middle. Use it for locked preview cards and for the deck.
- **Inverse (`--inverse`):** filled with the accent, text in `--on-accent`. Use it only for `type: "task"` cards, meaning the surprise cards in This or That and every card in Surprise Draw, so a task reads as a different kind of moment.

### Intensity

- **Shape:** five flame pips, each a 7px square with `border-radius: 0 50% 50% 50%`, rotated 45°.
- **States:** a filled pip is on; an outlined pip at 55% opacity is off.
- **Word:** always put the level word beside the pips (Light / Playful / Bold / Hot / Unfiltered), so colour is never the only signal.

### Buttons (`.sg-btn`)

- **Shape:** pill.
- **Heights:**
  - 48px by default.
  - 56px (`--lg`) for the single main action on a screen.
  - 44px (`--sm`) in rows.
- **Variants:**
  - `--primary` is the accent fill.
  - `--ghost` has a `--line-2` border.
  - `--quiet` is a plum-2 fill.
  - `--text` is a bare label.
  - `--danger` is error-coloured text. Keep it apart from other actions and always confirm it.
- **States:**
  - Hover: brightness 1.1.
  - Pressed: scale 0.98 and brightness 0.94.
  - Focus: a 2px rose outline with a 3px offset.
  - Disabled: opacity 0.45 and `not-allowed`.
  - Loading: a 16px spinner before the label, with `aria-busy`. The button stays the same width.
- **One primary per screen.** On the pack page the buttons stack full width on phones, because "Купить за 6,90 €" and "Попробовать 2 карты бесплатно" do not fit side by side.

### Forms

- **Label:** always visible, above the field, 14px muted.
- **Field states:**
  - Focus: rose border plus a 3px rose ring at 22%.
  - Error: `--error` border, with the message under the field in `role="alert"`. The message says how to fix the problem.
  - OK: `--ok` border, for an applied discount code.
- **Validation:** validate on blur.
- **Checkbox:** 24px, radius 7. When on, it is a crimson fill with a white tick. The consent checkbox on sign-in starts unchecked.
- **Code entry:** six slots of 62px, backed by one real input with `autocomplete="one-time-code"` and `inputmode="numeric"`. Pasting fills all six. The copy says the link and code work for 30 minutes, matching `LOGIN_TTL_MS`. There is no resend countdown, just a "Send a new code" text button.

### Chips, filters, segment, tab bar

- **Chips:** 28px tall. They show information only and are not interactive.
- **Filter chips (`.fchip`):** 44px, with `aria-pressed`. When pressed, they turn bone with velvet text.
- **Segment (`.seg`):** buttons 40px tall inside a 4px padded track; the selected button is plum-3 and semibold. It is used for:
  - My games (Owned / Favourites / Recent)
  - the store filter
  - the GAME ROOM timer: 10 / 15 / 20 / 25 / 30 minutes. The players pick one and the start button reads "Start: 20 minutes".
- **Tab bar:** four tabs. The current tab has bone text, a crimson-ink icon and a 2px bar above it. "Minu mängud" and "Мои игры" fit at 390px.

### Player flows

- **Questions:** depth runs light to deep. A 5-step depth track and a progress line sit above the card. The buttons are Back, Next card, and Finish on the last card.
- **This or that:** Player 1 picks in secret, then a full-screen hand-off says "Pass the phone to Player 2" with nothing of the pick visible. Player 2 picks, then both cards flip together. Surprise task cards appear between choices as inverse cards, with Skip and Done.
- **Guess:** a scoreboard (2–1) sits above the card. The guesser's answer locks before the reveal.
- **Challenge:** a turn indicator (Player 1 or 2). Skip is always shown next to Done, at the same size.
- **Surprise:** one card is drawn from a face-down deck. The buttons are Skip and Draw next card.
- **Player names:** players are "Player 1" and "Player 2" by default. Custom names can come later. They live in the session only.
- **GAME ROOM:** the intro page holds the story, Set the scene, Rules, numbered steps and the timer choice. The play screen shows the timer ring (r68, stroke 6), the current step card, and Back / Next step / pause.

### Checkout sheet

- **Layout:** a bottom sheet over the dimmed pack, radius 24 on top.
- **Discount:** the code field shows the applied state ("DEMO10 applied: 10% off.") with a Remove link. The price lines are price, discount and total, in tabular numbers.
- **Withdrawal checkbox:** "Open the pack right away. I understand that once it opens, I lose the 14-day right of withdrawal." is a placeholder. It needs legal review before launch, like the other DRAFT pages in the seed.

### "Taganen lepingust" (withdrawal from a purchase)

- **The law sets three things** (VÕS § 56⁴), so they do not change with the design: the name "Taganen lepingust", the button "Kinnitan taganemise", and that the way there stands out. It is the one outlined button among the footer's links, and a full-width outlined button under the phone menu's links.
- **Signed out:** two rows on a panel say who has the fourteen days and who does not, then name, order number and e-mail.
- **Signed in:** the buyer's own purchases as a radio list, the whole row a control, each with its last day (`--ok`) or why there is no right. A purchase without the right can still be chosen: the form refuses nobody. The number is asked only for "Muu ost".
- **After sending:** the same rows as in the confirmation letter, on the same page. It says "later" when the letter has not gone yet.
- **Konto** has the link under each purchase that can still be withdrawn from.
- The age question never stands in front of this page.

### Admin (Estonian only)

- **Sidebar:** 248px, with sections Ülevaade, Pakid, Ajakiri, Lehed, Sooduskoodid, Loojad, Tellimused and Kasutajad.
- **Header:** the breadcrumb, the title, an "Avaldatud" status, and the "Eelvaade" and "Salvesta" buttons.
- **Main column:**
  - Põhiandmed, with ET / EN / RU tabs that each show a filled check.
  - The cards table: drag handle, number, level, ET text, EN and RU status, and edit.
- **Editing a card:** one row at a time expands to three side-by-side textareas (ET / EN / RU), a 1–5 level selector, and Kustuta kaart / Tühista / Valmis.
- **Right column:** a live card preview with a language switch, and the settings: world, type, intensity, price, free preview count, accent swatch, featured switch and slug.
- **Missing translation:** card 8 shows RU missing. That state is for the demo only; the seed has every translation. A missing translation always shows a "!" mark, not colour alone.
- **Admin sizes:** inputs are 40px and the type is 14px, because this is a desktop tool.

### Share image (link previews)

The picture a chat app shows next to a shared SASSYGAME link (Telegram, WhatsApp, iMessage, Slack).

- **File:** `app/public/og/share-2.jpg`, 1200 × 630, about 90 KB (17.12; `share.jpg` before it). Its source is `share-image.html` in this folder; the comment at its top says how to render it again.
- **What it shows (17.12):** a hand of three cards dealt face up, each one of the site's own photos (Maria's red kiss, the couple, her red silhouettes) with the flame in two corners like a playing card's pip, over the crimson light, and the logo below. Sensual, not explicit, because a chat app shows it to anyone the link is sent to. No other words, so one picture serves every language.
- **Safe area:** everything sits inside the middle 630 × 630 square, because some apps crop to a square.
- **Where it is used:** every page, through `SHARE_IMAGE` in `app/src/components/content/metadata.ts`. A journal article or a pack with a cover of its own shows that cover instead.
- **Changing it:** give the new file a new name and change `SHARE_IMAGE`. Chat apps keep the picture they fetched for an address.

## Motion

Only `transform` and `opacity` animate. Exits are faster than entries. A new tap interrupts any animation that is running.

| Moment | Timing | What moves |
|---|---|---|
| Next card | 260ms in, 180ms out | The old card goes 24px left and fades (ease-in). The new card comes in from 24px right with `--ease`. Back reverses the direction. |
| Reveal (this or that, guess) | 420ms | Both cards flip on the Y axis with `--ease` and `backface-visibility: hidden`. Matching picks then get a 150ms accent border. |
| Draw (surprise) | 200ms, then 420ms | The top card lifts 12px and scales to 1.02, then flips. |
| Sheet | 280ms in, 200ms out | Slides up from the bottom; the scrim fades over 200ms. Drag down or tap the scrim to close. |
| Press | 90ms, 140ms release | Scale 0.98. |
| Selection | 150ms | Colour and background only. |
| Timer ring | 1s steps, linear | When it reaches zero, the ring fills and the phone vibrates once where supported. No pulsing. |
| `prefers-reduced-motion` | 150ms | Every slide, lift and flip becomes a crossfade. |

`--ease` is `cubic-bezier(.2, .7, .2, 1)`, as it is now. The 900ms deal animation in `hero.module.css` is fine as the single page-load moment, but it needs a reduced-motion fallback.

### More motion, on the options site (03.12.2026)

After the feedback "more animation, a sexier feel" option A got a motion layer with one idea, touch: the velvet keeps the trace of a hand and lets it go, the spotlight flickers like a candle and leans towards the finger, cards are dealt with weight and tip under a press, a band of gold foil crosses each card, the questions card can be swiped away, and on the reveal both cards lie face down, turn over together and throw a few sparks. It is a layer on the options site (`design-options/src/fx/`, see `design-options/README.md`), it is off for a device that asks for less motion, and it is a sketch of the feel, not a specification: if this direction is chosen, pick the two or three moments that matter and build those in the app.

## Space

- **Base unit:** 4px, with the steps 4, 8, 12, 16, 20, 24, 32, 40 and 56.
- **Phone:** 20px gutter and 36–40px between sections.
- **Desktop:** 56–72px between sections and 1200px content width.
- **Touch targets:** 44px minimum, with at least 8px between them.

## Open points

- **Journal images:** the journal art is placeholder light in the moodboard's spirit until Maria's images arrive.
- **Not checked in the browser:** the canvas frames were written by hand and not rendered or measured. Check text fit again in the real app, above all in Estonian and Russian.
