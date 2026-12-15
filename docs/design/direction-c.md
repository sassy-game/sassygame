# Direction C: Your turn. My turn.

A third design direction for the same screens, copy and data. It came in as a finished prototype from outside the design canvas (02.12.2026). Direction A ([README.md](README.md)) is unchanged and is still the one the app follows. Nothing in `app/` implements C.

- **Prototype:** `design-options/src/tess/` (plain HTML, CSS and JavaScript, hash routes, no build step). On the options site it is option C, "Tess".
- **On the canvas** as the page "C: Your turn. My turn. (Tess)": 23 frames (22 phone, 1 desktop). They are stills taken from the prototype on 02.12.2026, one state each, with the demo copy from the seed. For motion and every other state the prototype is the reference.
- **Checked:** every listed screen at 390 x 844 px in a desktop browser on 02.12.2026: no sideways scroll, no script errors. Not seen on a real phone.
- **A dark look on the same prototype** came in later the same day. It is kept as its own direction, E ([direction-e.md](direction-e.md)); C is unchanged.

## The idea

Two people share one phone, so the phone is the thing that moves. C makes that the design: a pocket deck of printed paper cards, and screens that always say who holds the phone, what stays private during the hand-over, and when both look.

- **Light, not dark.** Warm paper is the ground. This is the only direction that leaves the dark velvet of the brand.
- **Print, not glow.** Cards are matte paper with overprinted flat shapes, stacked edges and a small central seal.
- **One typeface.** Onest carries headings and text. Yeseva One is not used.
- **Players have colours.** Player 1 is lavender, player 2 is peach. The colour always comes with the written name and a filled dot.

## Tokens

| Token | Value | Use |
|---|---|---|
| Canvas | `#F8F2E9` | Public surfaces |
| Stock | `#FFFAF2` | Inputs, panels, quiet actions |
| Ink | `#27192E` | Headings, prompts |
| Secondary | `#514257` | Body text, metadata |
| Crimson | `#AA173E` | Main actions, current tab |
| Lavender / purple | `#E8DBFB` / `#593981` | Player 1 ground and ink |
| Peach / rust | `#F8D7C5` / `#893C25` | Player 2 ground and ink |
| Control border | `#8A7283` | Edges of inputs and quiet actions |

Contrast measured by the prototype's author: ink on canvas 14.9:1, button text on crimson 7.0:1, player 1 label 6.9:1, player 2 label 5.7:1, control border 3.9:1. These numbers were not measured again here.

## Cards

- **Six backs,** one per pack kind, different in outline as well as colour: overlapping forms (Questions), opposing blocks (This or That), an eye (Guess), a bolt (Challenge), a burst (Surprise), nested doorways (Game Room). The drawings are in `ui.js`, the inks per deck in `style.css`.
- **Question depth** moves the face from lilac to rose over the five levels. The level is always written ("Level 1 of 5") with filled dots.
- **The surprise task** inside This or That has a yellow face, so it reads as a change of activity.

## Play screens

| Game | Order of states |
|---|---|
| Questions | Deal, the active player reads, Next or Skip changes the player. Back restores card and player. |
| This or That | Player 1 picks, covered hand-over, player 2 picks, two sealed cards, both turn together, result. |
| Guess | One answers, covered hand-over, the other guesses, sealed answer, explicit reveal, Right or Wrong, score. |
| Challenge | Player and task, Done or an equally large Skip. |
| Surprise | Shuffle, draw without repeats, continue or restart. |
| Game Room | Story, set-up and rules once; then one step at a time with the timer always readable. |

- The stage tints toward lavender or peach for the active player. A shared moment uses a neutral stage and a "Both players" marker.
- During a hand-over the secret value is meant to be absent from the page, also for screen readers. The prototype's own notes say so; it was not tested again here.
- The game hides the tab bar and keeps its exit visible.

## Motion

Deal, turn over, throw or settle (drag), shuffle, fan (pack page), reveal, tilt under the pointer, and a two-pixel drift at rest. Every gesture has a button. A device that asks for less motion gets a still version with a "Play them" switch; the choice is remembered.

### More motion, on the options site (03.12.2026)

Option C got a motion layer with one idea, flirt, made of paper and ink: watercolour blooms in the colour of the player whose turn it is, headings that slip out of print register for a moment, a pen that draws a heart, squiggles under section titles and a circle round the chosen answer, papers that flutter in, a wink on the card back, and on a match the two cards lean cheek to cheek under a kiss stamp and a burst of paper chads. A mismatch gets a small head shake. It is a layer on the options site (`design-options/src/fx/`, see `design-options/README.md`), it is off for a device that asks for less motion, and it is a sketch of the feel, not a specification: if this direction is chosen, pick the two or three moments that matter and build those in the app.

## Screens in the prototype

Age gate, home, the three worlds, pack page, the five players, Game Room scenario, card gallery (`#/cards`), store, checkout, my games, account, sign in, install guide, journal and article, terms, and an Estonian pack editor. Estonian is the default language; English and Russian switch in the header.

Sign in, checkout, purchases and the editor are simulated in the browser. Nothing leaves the device.

## If C is chosen

- The dark tokens in `app/src/app/globals.css` and the card faces change as a whole: this is a re-skin of every public screen, not an addition.
- The prototype's order of work fits the app: card and player roles first (Questions), then the private rounds, then the public shell.
- The admin keeps its own layout (`admin.md`); C does not change it.

## Open points

- A light public theme next to the dark moodboard is the main question for the owner.
- Not checked on a phone, in Safari, or with a screen reader.
