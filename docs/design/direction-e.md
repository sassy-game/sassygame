# Direction E: Closer, after dark.

A fifth design direction for the same screens, copy and data. It came in as a finished prototype from outside the design canvas (02.12.2026). It is a second, dark look on the prototype of direction C ([direction-c.md](direction-c.md)): the screens, the game flows, the routes and the copy are the same; the material, the type and the card drawings are new. Direction A ([README.md](README.md)) is unchanged and is still the one the app follows. Nothing in `app/` implements E.

- **Prototype:** `design-options/src/iris/` (plain HTML, CSS and JavaScript, hash routes, no build step). On the options site it is option E, "Iris".
- **On the canvas** as the page "E: Closer, after dark. (Iris)": 23 frames (22 phone, 1 desktop). They are stills taken from the prototype on 02.12.2026, one state each, with the demo copy from the seed. For motion and every other state the prototype is the reference.
- **Checked:** every listed screen at 390 x 844 px in a desktop browser on 02.12.2026: no sideways scroll, no script errors. Not seen on a real phone.

## The idea

The same promise as C: one phone moves between two people, so every screen says who holds it, what stays private during the hand-over, and when both look. E puts that in a dim room instead of on paper.

- **Dark again.** Near-black plum is the ground, as in the brand's velvet. C stays the only light direction.
- **Silk and lacquer.** A folded strip of oxblood silk under one raking red light, and a deck of dark lacquer cards with fine drawn lines.
- **Two typefaces.** Cormorant Garamond for the cover line and the hand-over; Onest for prompts, controls and everything else. Yeseva One is not used.
- **Players have colours.** Player 1 is lilac on violet, player 2 is warm rose on plum. The colour always comes with the written name and a filled dot.

## Tokens

| Token | Value | Use |
|---|---|---|
| Canvas | `#100A10` | Site background |
| Raised plum | `#21151E` | Panels, controls, quiet actions |
| Ivory | `#F7ECE7` | Headlines, main text |
| Secondary | `#DBC7D1` | Supporting text |
| Crimson | `#C91440` | Main action fill |
| Rose ink | `#FF91A9` | Text links, current tab |
| Violet / lilac | `#34233E` / `#E6BBF4` | Player 1 ground and ink |
| Plum / warm rose | `#432532` / `#FFC0AF` | Player 2 ground and ink |
| Control border | `#A28298` | Edges of inputs and quiet actions |

Contrast measured by the prototype's author: main ink on canvas 16.9:1, button text on crimson 5.5:1, player 1 label 8.8:1, player 2 label 8.7:1, control border on raised plum 5.2:1. These numbers were not measured again here.

## The photo

E is the only direction that uses a photograph: `assets/oxblood-silk.webp` (87 KB), dark silk on a lacquer table. It sits behind the cover on the home page, the age gate and the hand-over panel, always under a dark gradient. According to the prototype's notes it was generated for this design; it is not a stock photo and shows no people. The six card backs and all card surfaces are drawn in code.

## Cards

- **Six backs,** one per pack kind, all with a narrow inset frame, a thin layered edge and one line drawing: intertwined curves (Questions), a crossed mirror (This or That), an eye (Guess), a lightning slash (Challenge), a four-point flare (Surprise), a doorway (Game Room). The drawings are in `ui.js`, the six foil tones in `style.css`.
- **Faces** carry warm ivory prompts on quiet plum, rose and wine surfaces.
- **Question depth** warms the lower edge of the face from lilac to wine over the five levels. The level is always written ("Level 1 of 5") with filled dots.
- **The surprise task** inside This or That has a lit wine face with warm trim, so it reads as a change of activity.

## Play screens

The order of states is the same as in C (see the table in [direction-c.md](direction-c.md)). What E changes:

- The hand-over is a closed curtain: a silk panel with the receiving player's name in Cormorant Garamond, a lock, and one clear "I'm ready" action.
- The reveal holds the two sealed cards closed for a moment, then turns both together.
- The stage tints toward violet or burgundy for the active player; a shared moment uses a neutral stage and a "Both players" marker.

## Motion

The same set as C (deal, turn over, throw or settle, shuffle, fan, reveal, tilt under the pointer, a small drift at rest), with a moving reflection on the lacquer that follows the pointer. Timings from the prototype's notes: cover title 535 ms and lead card 615 ms; deal 560 ms; throw 400 ms; flip 525 ms; fan 620 ms; shuffle 590 ms; hand-over panel 460 ms; reveal 680 ms with the first 18% held closed; a 620 ms light pulse when the next question reaches a new level.

Every gesture has a button. A device that asks for less motion gets a still version with a "Play them" switch; the choice is remembered.

### More motion, on the options site (03.12.2026)

Option E got a motion layer with one idea, slip: the silk photo moves like cloth and ripples under a finger, a curtain closes for the hand-over and parts when the next player is ready, a veil slips off a card as it turns, petals fall on a match and at the end of a pack, and screens slide in like fabric. It is a layer on the options site (`design-options/src/fx/`, see `design-options/README.md`), it is off for a device that asks for less motion, and it is a sketch of the feel, not a specification: if this direction is chosen, pick the two or three moments that matter and build those in the app.

## Screens in the prototype

The same list as C: age gate, home, the three worlds, pack page, the five players, Game Room scenario, card gallery (`#/cards`), store, checkout, my games, account, sign in, install guide, journal and article, terms, and an Estonian pack editor. Estonian is the default language; English and Russian switch in the header.

Sign in, checkout, purchases and the editor are simulated in the browser. Nothing leaves the device.

## If E is chosen

- It is close to the app as built: dark ground, crimson action, Onest. New are Cormorant Garamond for two moments, the lacquer card with its line drawings, the silk photo and the player colours.
- The photo needs a decision before it ships: who owns it, and whether a generated image is acceptable for the brand. The design also works with the gradients alone.
- Build order as for C: the card and the player roles first (Questions), then the private rounds with hand-over and reveal, then the public shell.
- The admin keeps its own layout (`admin.md`); E does not change it.

## Open points

- Three of the five directions are now dark with a red accent (B, D, E). What sets E apart is the hand-over flow of C in a dark material.
- Not checked on a phone, in Safari, or with a screen reader. The prototype's own notes say the same.
