# Direction B: Low light

A second design direction for the same screens, copy and data. Direction A ("velvet card table", in [README.md](README.md)) is unchanged and is still the one the app follows. Nothing in `app/` implements B.

B is on the same private canvas as A, on two more pages: **B: Low light, phone** (25 frames) and **B: Low light, desktop and system** (desktop home and the system sheet). Three B frames are clickable: the questions player, the My games tabs and the install guide.

The B frames were rendered once in a desktop browser from static copies, and what was off was corrected. They have not been seen on a phone. See "Open points".

## The idea

The moodboard is photographs of red light in a dark room. A answers it with an object, a playing card on velvet. B answers it with the light itself.

- **The screen is the card.** There is no card component. A question fills the screen as one large sentence. (Withdrawn in the live prototype on 29.11.2026: cards are glass objects there. See "Cards" under "Live prototype".)
- **The light is the brand.** Its colour is the world, its shape is the pack kind, and its height is how deep the game has gone.
- **Text hangs from the bottom left** in Onest Light, like a subtitle. Controls sit under it, in thumb reach.
- **Two screens break the rule on purpose:** lights off for passing the phone, lights on for a surprise card.

## A and B side by side

| | A: Velvet card table | B: Low light |
|---|---|---|
| What you remember | The card: frame, corner index, suits | The light: colour, shape, height |
| Sentences | Yeseva One, centred on the card | Onest Light, large, bottom left |
| Yeseva One | Headings, card text, world names | The three world names only |
| Surfaces | Plum panels, chips, pills, borders | No panels: space and hairlines |
| Main button | Accent-coloured pill | Bone, radius 14, same on every screen |
| A pack looks like | A card with title and suit | A window with its light inside |
| Depth and intensity | Flame pips and a depth track | The light sinks and reddens; five dots and the word stay |
| Passing the phone | Pass screen with a face-down card | Lights off |
| Surprise cards | Inverse card | Lights on: the screen fills with the world colour |
| Scenario timer | Ring | A door of light that narrows |
| Cost | Card component, suits, panels, chips | One light layer and six gradients |

Both read the same fields: pack `kind`, `intensity`, card `level` and `type`. Choosing B changes no schema.

## Tokens

B keeps every brand colour and both fonts. All of A's fixes apply (`--faint`, `--crimson-ink`, `--error`). B adds:

| Token | Value | Use |
|---|---|---|
| `--night` | `#0b0509` | Lights-off ground; inside of pack windows |
| `--hair` | bone at 13% | Dividers only |
| `--edge` | bone at 50% | Control borders, 4.7:1 on velvet. Replaces A's `--line-2` |
| `--light`, `--light-ink` | per world | The world's light, and its text-safe version |
| `--lc` | per level | The light colour at the current level |
| `--lit-a`, `--lit-b`, `--lit-ink` | per world | Ground gradient and text colour of a lights-on screen |
| `--r-ctl` / `--r-tile` / `--r-sheet` | 14 / 20 / 28px | Buttons and fields / windows / sheet. B has no pills |
| `--glide` | `cubic-bezier(.4, 0, .2, 1)` | Light movement |

The values and the per-world and per-level rules are in [direction-b-light.css](direction-b-light.css).

Level colours (`--lc`). Levels 1 to 5 mix the world light toward crimson by 0, 22, 45, 68 and 90%, so every game ends at the same ember red:

| | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| QUESTIONS | `#e8a0b4` | `#e18097` | `#da5f78` | `#d23e59` | `#cb1e3b` |
| GAMES | `#e0162f` | `#db152f` | `#d5132f` | `#d0122e` | `#ca112e` |
| GAME ROOM | `#b9a6e8` | `#bc85bf` | `#c06394` | `#c3406a` | `#c61f41` |

Level is the card `level` in the questions player and the pack `intensity` everywhere else.

## The light

One light component per screen, absolutely positioned behind the content and `aria-hidden`. It takes the world, the pack kind and the level.

### Six lights, one per pack kind

| Kind | Light | What it says |
|---|---|---|
| `questions` | Glow | One light that sinks as the questions go deeper |
| `this_or_that` | Pair | Two lights facing each other: two picks |
| `guess` | Eclipse | The answer is hidden behind the disc |
| `challenge` | Beam | A spotlight on whoever has the turn |
| `surprise` | Scatter | Lights that land somewhere new on every draw |
| `room` | Door | A door left open. In play it is the timer |

A pack is drawn as a window: ratio 5:7, radius 20, `--night` inside, the kind's light, the title at the bottom left over a dark fade. The same six gradients are written in percent (`.sig--*`), so one rule fills a 46px thumbnail in a list row and a 164px tile in the grid.

### How to draw it

- Every light is a plain gradient. Radial for glow, eclipse and scatter. Conic with a mask for pair and beam. A rectangle with a box-shadow for the door.
- No `filter: blur()`, no images, no canvas element.
- Animate `transform` and `opacity` only. The canvas moves `top` to keep the demo short; in the app use `translate` and `scale`.
- Grain is one 200px tile at `mix-blend-mode: overlay` over the light layer. It gives the photographic feel and hides banding in dark gradients. Ship it as the inline SVG in the CSS file or as a small PNG.

### The shade rule

Muted and faint text pass only on the bare ground or under the full shade. Over a light, small text is bone.

- **Full shade (`.shade`):** a gradient from transparent to velvet over the lower 64% of the screen, at full strength in the lower third. Use it when the light stays above the text: challenge, surprise draw, reveal, guess. Under it, muted text is 6.7:1 and faint text is 4.8:1.
- **Soft shade (`.shade--soft`) with bone small text (`.on-light`):** use it when the light ends up behind the text, as in the questions player at levels 3 to 5. The full shade hid the level 4 and 5 lights almost completely when rendered. Bone on a bare light is 5.2:1 at level 3 and 7.4:1 at level 5.
- **Pale lights stay above the text.** Bone on a bare level 1 rose or lavender core is only 3.3:1, and about 4:1 at level 2.
- **Top bar:** keep the bright core of a light away from it. On page heroes the glow sits behind the horizon arc, so only its upper edge shows.
- **Container height:** give the light's container enough height for the whole light. A light cut off by its container shows a hard edge.

## Screens that differ from A

- **Home and age gate:** a horizon. A large dark disc with a lit rim, and the glow behind it. The headline sits on the dark side, under the arc.
- **World page:** packs in a two-column grid of windows. Underlined tabs filter by kind.
- **Pack page:** the pack's light at its intensity, then title, facts as plain text (dots and word, usage, card count), two stacked buttons. The two free preview cards are shown as their actual sentences.
- **Questions player:** the light sits level with the current tick on a five-step rail at the right edge. It moves down, shrinks and reddens as the level rises. A 2px line under the top bar shows progress through the pack.
- **This or that:** two lights, one from the top edge and one from the bottom, with the prompt between them. Each half of the screen is one tap target.
- **Pass the phone (lights off):** ground `--night`, one standby ember, no other light. It is the darkest screen in the app, so nothing of the first pick can be seen.
- **Reveal:** the same choice slides the two lights into one. Different choices leave two lights apart. The picks are also written out, so the lights are never the only signal.
- **Surprise card inside a game (lights on):** the ground becomes `--lit-a` to `--lit-b`. Text and the main button swap to `--lit-ink`. White on the GAMES ground is 5.9:1 to 8.0:1.
- **Surprise Draw:** the pack's own scattered lights, moved on every draw. It does not use lights on, because here the task cards are the game and not an interruption.
- **Guess:** the locked answer sits inside the eclipse. Score is two large numerals under the top bar.
- **Challenge:** a beam from the top. Skip and Done are the same size.
- **GAME ROOM intro:** a door of light. The timer is set with minus and plus in steps of 5 inside the scenario's range, and the start button repeats the choice ("Start: 20 minutes").
- **GAME ROOM in play:** the door is the timer. Its width follows the time left and a thin outline shows the starting width. The time is also there as numerals and as a progress line.
- **Lists (store, My games, account):** rows on the bare ground with hairlines. Each pack row starts with its small window.
- **Forms:** a label and a line. The focused line is bone and 2px. Forms sit in the top half of the screen, clear of the keyboard.

Not redrawn for B: the admin and the desktop pack page. The admin is a work tool; it keeps A's layout and would take B's buttons and fields.

## Type

- **Onest Light (300)** for everything said out loud: 44/1.06 for page headlines, 34/1.14 for the sentence in play, 28/1.2 for titles, 21/1.4 for story text. Letter-spacing from -0.022em at 44px to -0.004em at 21px.
- Weight 300 needs size. Nothing lighter than 400 is set below 20px.
- **Onest 400 to 600** for interface text: 17/500 row titles, 17 lede, 16 body, 14 secondary, 13 captions, 12 tab labels.
- **Numerals:** Onest Light, tabular, 64 to 72px for the timer.
- **Yeseva One** only for QUESTIONS, GAMES and GAME ROOM.
- No new font files. `fonts.ts` already loads both families with Estonian and Cyrillic.

Text-length check at 390px: "Lähemale, kaart kaardi haaval." and "После заката" at 44px, and "Попробовать 2 карты бесплатно" on a full-width button.

## Controls

- **Buttons:** 52px tall, 44px in rows, radius 14.
  - Lit: bone fill, velvet text. One per screen.
  - Line: `--edge` border.
  - Plain and danger: text only.
  - States as in A: hover brightens, pressed scales to 0.98, disabled is 40% opacity, loading shows a spinner. Focus is a 2px bone outline with a 3px offset.
- **Price control in rows:** 44px, radius 12, `--edge` border. "Yours" is text with a tick, no border.
- **Tabs and filters:** underlined words, 46px tall. The selected one is bone with a 2px bone line.
- **Intensity:** five 6px dots plus the level word.
- **Fields:** 54px, 20px text in weight 300, a 1px `--edge` line underneath. Error and OK states colour the line and add a message under it.
- **Code entry:** six underlined cells of 64px over one real input, as in A.
- **Checkbox and radio:** 24px and 22px. On is a bone fill with a velvet tick or dot.
- **Tab bar:** icons and labels as now. The current tab is bone, with a small red light sitting on the hairline above it.

## Motion

Text is quick and light is slow. The words change in 200ms so the game never waits. The light takes its time behind them and the next tap can always interrupt it.

| Moment | Timing | What moves |
|---|---|---|
| Next card | Text 200ms, light 700ms | Text crossfades. The light glides to its new height, size and colour with `--glide`. |
| Lights off | 300ms | After the first pick the lights fade to night. Only the ember stays. |
| Reveal | 500ms | Both lights come up together, then merge or stay apart. |
| Lights on | 380ms | The world colour grows from where the light was until it fills the screen. Use a scaled circle, not `clip-path`. |
| Draw | 420ms | The scattered lights move to new places while the text crossfades. |
| Door timer | 1s steps, linear | Door width follows the time left. At zero it closes and the phone vibrates once where supported. |
| Sheet, press | 280ms in, 200ms out; 90ms | As in A. |
| `prefers-reduced-motion` | 150ms | Lights jump to their new place. Everything else crossfades. The timer keeps counting. |

### More motion, on the options site (03.12.2026)

The prototype's light got a pulse. It beats like a heart (two beats, then a rest): about 54 a minute on the first level, quicker with every level, quicker again while "Hold to reveal" is held, and racing after a match before it settles. A touch leaves warmth that lingers for about three seconds and cools from white to the world's colour; a resting finger warms its place more and more. A new screen arrives on a breath of mist, and the words of a title arrive warm and cool down. It is a layer on the options site (`design-options/src/fx/`, see `design-options/README.md`), it is off for a device that asks for less motion, and it is a sketch of the feel, not a specification: if this direction is chosen, pick the two or three moments that matter and build those in the app.

## Live prototype

Direction B also exists as a working prototype with motion, in `design-options/src/juno/` (see `design-options/README.md`). It was built after the feedback "more animation, more movement, a sexier feel". What it adds to the frames:

- **One light layer for the whole app.** A WebGL canvas sits behind every screen. Each screen describes its lights and the engine glides from one description to the next, so the same light travels with you from screen to screen.
- **The light is alive.** It breathes (about 3.5% in size, a 9 second cycle), drifts a few pixels, and its edges move like light through silk. There is fine moving grain.
- **It answers touch.** A warm trace follows the finger, and every light leans a little toward it.
- **Things arrive softly.** Text and controls come in one after another, 70ms apart, rising 16px from a blur, like eyes adjusting to the dark.
- **Hold to reveal.** After both players have picked, the button must be held for 0.9 seconds. While it is held the two lights move toward each other; let go early and they drift back. The wait is the point.
- **Lights off and lights on are transitions now.** The lights fade to night for the hand-off. A surprise card floods the screen with the world colour from the middle outward.
- **The games can be played:** this or that end to end, guess (the eclipse slides away to show the answer), challenge (the beam swings to the other player), surprise draw (the lights scatter to new places), and the scenario timer (the door narrows; the demo clock runs 20 times faster).
- **Small touches:** a two-beat pulse on the hold button, a short vibration on picks and reveals where the phone supports it.

Checked in a desktop Chromium browser only. Not checked on a phone or in Safari.

### Cards (added 29.11.2026)

Feedback after the first prototype: the product is made of cards, a lot of them, so the cards must be objects worth looking at and they must move. The first rule of this direction ("the screen is the card, there is no card component") is therefore withdrawn in the prototype. The frames on the canvas still show the older, card-less screens.

**The card is smoked glass.** The light of the screen passes through it. Nothing else about the direction changes: the light still carries the world, the pack kind and the level.

| Part | What it is |
| --- | --- |
| Shape | 5:7, corner radius 7.2% of the width. Every size hangs on one number, the card's width (`--cw`). |
| Face | Dark glass at 60% (`rgba(17, 8, 14, .6)`), darker under the words, clear at the top. A glow in the level colour rises from the bottom edge. |
| Rim | 1px. Brightest where the light comes from; the bright part moves round the edge as the card tilts. |
| Sheen | One soft diagonal band that slides across the face with the tilt. |
| Index | Top left: the card's number over the sign of its pack kind, as on a playing card. The same again bottom right, turned over. |
| Words | Bottom left, Onest Light, 9.8% of the card's width (8.4% for long texts). The level name sits above as a caption. |
| Level | Five marks, bottom left, rising in height. As many are lit as the level. The whole card takes the level colour (`--lc`). |
| Back | Night ground, the light sign of the pack kind (the same drawing as a store tile), fine engraved lines over it, a thin frame, the S. |
| Engraved lines | Two sets of fine lines, almost alike, laid over each other. They make slow moiré bands that shift when the card tilts. Rings for questions, guess and this or that; rays for challenge; dots for surprise; upright lines for the Game Room. |
| Lights-on card | The surprise card inside a game is pale (`#fffaf7` to `#ecd9d3`) with velvet text, on the flooded screen. |

**Six decks.** Questions, This or that, Guess, Challenge, Surprise, Game Room. Each has its own back and its own sign in the index. The prototype has a screen that shows all six at all five levels ("Cards: the six decks").

**How cards move.** A card's place is five numbers (`--x`, `--y`, `--rz`, `--flip`, `--s`) and one transition between them, 740ms with a slight overshoot. That keeps every movement in the same hand.

| Movement | When | How |
| --- | --- | --- |
| Deal | A new card | The top card of the deck rises, grows to full size and turns face up in one movement, with a small hop. |
| Throw | Next card, or a swipe | The card follows the finger and leans with it (0.055° per pixel). Past 30% of its width, or a fast flick, it flies off and fades. Short of that it comes back. |
| Tuck | Back, or skip | Going back, the card returns to the top of the deck and the earlier card comes in from the left. A skipped card slides under the deck. |
| Flip | Tap, reveal, guess | A half turn about the upright axis. |
| Shuffle | Before a random draw | The cards fan apart, cross and gather, in three steps of 170ms. |
| Fan | Pack page | Five backs spread from one stack, 13° apart, 70ms after each other. Their colours run from the pack's first level to its last. |
| Tilt | Always | The top card leans up to 7.5° toward the finger or the mouse, or with the phone itself where the browser allows. Left alone it sways slowly. |
| Flare | A level deeper than the last card | The card brightens once and its level marks light up one after another. |
| Rise | A challenge done | The card lifts up into the beam and fades. |

**The deck under the top card** shows only its lower edges, so the glass above stays clear. It opens up while the top card is dragged, thrown or shuffled.

**Screens that changed in the prototype**

- Questions, challenge, surprise draw: the words are on a card on a deck. Swipe or use the buttons.
- This or that: the two choices are two wide cards. The picked one straightens and turns face down before the phone changes hands.
- Pass the phone: the pick lies face down in the dark, in a faint halo.
- Reveal: two small cards, face down. Holding the button turns both. The same choice brings them together; different choices leave them apart.
- Guess: the answer is a face-down card in front of the eclipse. A guess turns it over.
- Surprise card: the pale card, on the flooded screen.
- Pack page: the fan, in the light at the top.

**Less motion.** A device that asks for less motion gets a still prototype: no tilt, no sway, cards and lights change place at once. A note at the top says so and lets the reviewer play the motion anyway. This matters for review: on Windows the setting is often off without the owner knowing (a remote session, a performance setting), and then none of the above is visible.

Checked on 29.11.2026 in desktop Chromium at 390×844 and 375×667 (no sideways scroll, touch targets 44px or more, no script errors), and on the live site in desktop Chrome with the less-motion setting on, both still and with the motion played. Not checked: a real phone, Safari, the tilt from the phone's own movement.

For the build: the card and the deck are `design-options/src/juno/cards.css` and `cards.js`. One thing found on the way: animating the separate CSS `rotate` property on a card that is turned over made Chrome draw its empty face as well as its back, so every movement goes through the transform's own variables.

When this is built into the app, the light layer needs three things the prototype skips: a pause when the tab is hidden for long, a cap on the canvas size for very large screens, and a test on a low-end Android phone. The prototype already lowers the canvas resolution when frames get slow.

## How to choose

- **A** is the safer shop. A pack looks like a thing you can buy, and the card matches the words the product uses: packs, cards, draw.
- **B** is the more distinctive brand and is closer to the moodboard. As first drawn it was also less to build (no card component, no suits, no panels or chips). With the glass cards of the prototype that no longer holds: the card, the deck and their movement are real work.
- **They mix.** The split that holds together is A for the shelf (world page, store, pack cover) and B for play (player, hand-off, surprise card, scenario timer): you pick a card from the table, and the room goes dark when the game starts.
- If time allows only one, stay with A and take two screens from B: lights off for passing the phone and lights on for a surprise card. They are one background each and they are the two moments people will remember.

## Open points

- **Checked once, on a desktop browser only.** All 27 B frames were rendered in a desktop Chromium browser from static copies of the canvas files. Estonian and Russian text fits at 390px. Corrected after that render:
  - the system sheet, which a class-name clash had broken
  - the shade, which hid the level 4 and 5 lights
  - taglines that ran over the door light
  - lights cut off by their containers
  - spare height at the bottom of long pages
- **Not checked:** inside the canvas itself, on a real phone, or in Safari. On iOS look first at the conic gradients with masks (pair and beam) and at the grain's `mix-blend-mode`.
- **Slow phones.** The lights are gradients and cost little to paint, but test the 700ms glide on a low-end Android. If it drops frames, shorten it or cut to a crossfade.
- **Pack accent colour.** The admin lets a pack set its own accent. In B that becomes the pack's `--light`; it needs a text-safe `--light-ink` and a `--lit-ink` with it, checked for 4.5:1 before saving.
- **Withdrawal checkbox.** Drawn ticked to show the ready-to-pay state. It must start unchecked, and the wording still needs legal review.
