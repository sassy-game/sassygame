# Direction D: Lacquer and light

A fourth design direction for the same screens, copy and data. It came in as a working prototype from outside the design canvas (02.12.2026). Direction A ([README.md](README.md)) is unchanged and is still the one the app follows. Nothing in `app/` implements D.

- **Prototype source:** `design-options/src/cleo-src/` (React, Framer Motion, Tailwind 4; hash routes on one page). `npm install` and `npm run build` there write the static files to `design-options/src/cleo/`. On the options site it is option D, "Cleo".
- **On the canvas** as the page "D: Lacquer and light (Cleo)": 21 frames (20 phone, 1 desktop). They are stills taken from the prototype on 02.12.2026, one state each, with the demo copy from the seed. For motion and every other state the prototype is the reference.
- **Checked:** every listed screen at 390 x 844 px in a desktop browser on 02.12.2026: no sideways scroll, no script errors. Not seen on a real phone.

## The idea

A private card table after hours. Three things carry it:

- **Large editorial type,** calm and spacious.
- **Black-cherry lacquer cards** with fine engraved line work: the most detailed objects on the screen.
- **One thin line of red light** on the right edge of the card, plus a soft red wash behind it. The light never sits behind body text.

It is neither paper on velvet (A) nor glass with coloured light behind it (B).

## Tokens

| Token | Value | Use |
|---|---|---|
| Ground | `#140b12` | Page and phone |
| Raised | about `#24151f` | Floating tab bar, raised controls |
| Crimson | `#c8102e` | Main action, Questions, the lit edge |
| Bright crimson | about `#ed1743` | Highlight of the main button |
| Warm white | `#f4ece8` | Text |
| Rose | `#e8a0b4` | Games, editorial accents |
| Lavender | `#b9a6e8` | Game Room |
| Muted | about `#b9aaa6` | Secondary text |

The exact values (oklch) are in `src/styles.css` of the prototype source. The brand ground and crimson are the ones the app already has.

## Type

- **Prata** for headlines, world names, pack titles and large numerals. It has Latin and Cyrillic. It replaces Yeseva One.
- **Onest** 300 to 600 for interface text and for every card prompt. Prata is not used for long prompts.
- Home headline 47 px, world title 52 px, pack title 50 px, card prompt 23 to 24 px (never under 18), labels 12 px in capitals with wide tracking.

## Cards

- **Face:** almost full width with 20 px gutters, radius 28 px, 24 px padding. Pack glyph and kind on the top left, card number on the top right, the prompt left aligned in the middle, level marks and "Level N of 5" with its word at the bottom. A fine inset frame 10 px from the edge. The lit edge on the right, 2 px wide.
- **Question depth** changes more than colour: the engraved rings tighten and the halo grows from level 1 to 5. The level is always written.
- **Six backs,** same lacquer and frame, one large engraving each: concentric circles (Questions), mirrored brackets with a dotted line (This or That), an eye with a diamond pupil (Guess), a rising arrow with an orbit (Challenge), an eight-point spark (Surprise), nested arches (Game Room).
- **Decks** show three to five layers and gather or fan on a spring. On the GAMES screen the decks stand free, without tiles; title and price sit under them.

## Layout and controls

- Main button: full-width pill, 54 px tall, crimson gradient.
- Second button: pill, at least 48 px tall, dark raised fill, thin border.
- Icon button: 44 px circle.
- Tab bar: a floating dock 12 px from the bottom, radius 25 px, four targets at least 58 px tall.
- On desktop the phone is a centred frame with a quiet backdrop.

## Motion

- Springs (stiffness 210 to 260, damping 21 to 24) for deal, gather, fan and reveal, 300 to 700 ms.
- Drag: the card follows the finger, leans up to about 14 degrees, and settles back under the threshold. A throw leaves in about 240 ms.
- Touch: a small tilt and a highlight that moves with the finger.
- At rest: a 6.2 s breath; the background light drifts over 9 s.
- This or That: about 680 ms of suspense, then both cards turn together.
- Every gesture has a button. A device that asks for less motion gets a note and a "Play them" button; the choice is remembered.

### More motion, on the options site (03.12.2026)

Option D got a motion layer with one idea, trace: the single line of red light is now alive. It runs one lap round the main card when a screen arrives and then rests as a slow spark on its edge, two heads race round anything that is pressed and meet on the far side, a scan line reads both cards during the suspense, and a match is tied into a figure of eight that pulses twice and lets go. Engravings draw themselves, the lacquer takes a slow pass of gloss, and dust shows only where the light passes. It is a layer on the options site (`design-options/src/fx/`, see `design-options/README.md`), it is off for a device that asks for less motion, and it is a sketch of the feel, not a specification: if this direction is chosen, pick the two or three moments that matter and build those in the app.

## Screens in the prototype

Age gate, home, the GAMES world, one pack page (After Dark), the five players, the Game Room scenario with its timer, card gallery (`#/cards`), store with a checkout sheet, my games, account, sign in, install guide, journal and two articles.

- The prototype has one pack page and one world page; the others would follow the same pattern.
- The language switch (ET, EN, RU) is on the age gate and in the account. Long Russian text is in the questions player and in the card gallery.
- Sign in, checkout and ownership are simulated in the browser. Nothing leaves the device.

## If D is chosen

- Ground and crimson stay. New: Prata, the lacquer card surface, the engraved backs, the floating tab bar.
- The card component and its motion are the bulk of the work. The app has no Framer Motion today; the springs can be written with CSS or added as a dependency, which is a decision for the build.
- The admin keeps its own layout (`admin.md`); D does not change it.

## Open points

- Not checked on a phone, in Safari, or with a screen reader.
- Contrast of the muted text on the lacquer surfaces was not measured here.
