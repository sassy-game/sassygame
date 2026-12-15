# Direction F: Quiet red

A sixth design direction, drawn on the design canvas on 15.12.2026 from the owner's own brief and reference photos. It is calmer than A to E: Apple-like dark, one red, white type, lots of air. The photos carry the mood; the interface stays out of their way. Direction A ([README.md](README.md)) is unchanged and is still the one the app follows. Nothing in `app/` implements F.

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

Every design review page (all six options and the overview) has a white "Kommentaar" pill at the bottom right. It opens a sheet: Meeldib / Ei meeldi / Muuda, "Märgi koht lehel" to point at a place on the screen, a text field and a name field (remembered in the browser). The comment goes to the team's Telegram through the app's route `/api/design-feedback`, with the option, the screen, the device and a link that opens the page with the place marked. How it is built: `design-options/README.md`, "The comment button".
