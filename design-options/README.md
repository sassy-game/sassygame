# SASSYGAME design options

Static pages where the design directions can be compared, each under a neutral name. Since 15.12.2026 they are served by the app itself at `/design` (the files are in `app/public/design`, built from this folder), behind the staging passphrase like every other page. They share no code with the app: the app only serves the files and passes comments on to Telegram.

- **Overview page:** every option in a phone frame, side by side. On a phone it is a plain list of options to open full screen.
- **Review bar:** on top of every design screen. Switch option, jump to a screen, open the side-by-side phone view, or hide the bar.
- **Names:** Mira, Juno, Tess, Cleo, Iris, Vera. They are labels only. The site never says which tool made a design.
- **Comment button:** on every page. A reviewer marks what she likes or what should change, optionally on a place on the screen, and it arrives in the team's Telegram. See "The comment button" below.

## Options

| Letter | Name | What it is | State |
|---|---|---|---|
| A | Mira | Playing cards on velvet. Static screens, clickable. | Ready |
| B | Juno | Light in a dark room. A live prototype with motion; the game flows can be played. | Ready |
| C | Tess | A printed paper deck on a light ground. A live prototype, made elsewhere; every flow can be played. | Ready |
| D | Cleo | Black lacquer cards with one line of red light. A live prototype, made elsewhere; every flow can be played. | Ready |
| E | Iris | Oxblood silk and a dark lacquer deck. The prototype of Tess in a second, dark look; every flow can be played. | Ready |
| F | Vera | Quiet red: Apple-like dark, one red, the owner's photos. Static screens from the canvas, linked like the app, in Estonian. Built from a private folder (see below). | Ready |

Design notes: `docs/design/README.md` (Mira), `direction-b.md` (Juno), `direction-c.md` (Tess), `direction-d.md` (Cleo), `direction-e.md` (Iris) and `direction-f.md` (Vera) in the same folder.

## Layout

```
design-options/
  src/
    build.py        builds ../site
    canvas/         the design frames (*.dc.html), sg.css (Mira), b.css (Juno)
    hub/            overview page, review bar, shared page shell
    juno/           the live prototype: index.html, live.js, light.js, live.css
    tess/           option C as it came in: static files, no build step
    iris/           option E as it came in: static files, no build step (one line changed in sw.js, see below)
    cleo-src/       option D as source (React, Framer Motion, Tailwind 4)
    cleo/           option D built from cleo-src/. Do not edit by hand.
    fx/             the motion layers: core.js for all, <id>.css + <id>.js per option
    api/            feedback.js: the comment button's function (Vercel Function, posts to Telegram)
    hub/feedback.js the comment button itself (bar.js loads it on every design page)
  site/             the stand-alone build (ignored by git; see "The old stand-alone site" below)

app/public/design/  the same pages, built for the app (build.py --app). This copy is committed.
```

### Rebuild option D

Only needed after a change in `cleo-src/`:

```powershell
cd design-options/src/cleo-src; npm install; npm run build
```

It writes `../cleo/` (the folder is emptied first). Then run the site build below.

## Build

```powershell
python design-options/src/build.py --app
```

This writes the pages into `app/public/design`. Commit that folder with the change: the app's deployment serves it at `/design`. Without `--app` the build writes the stand-alone copy into `site/` instead.

The build writes over the files and deletes nothing. To retire a page, remove it from `app/public/design` (and `site/`) by hand.

What the app build does differently:

- The overview gets `<base href="/design/">`, because the app serves `/design` from `/design/index.html` (a rewrite in `app/next.config.ts`).
- `options.js` sets `SG_FEEDBACK_API` to `/api/design-feedback`, the app's own route for the comment button.
- No `vercel.json`, `.vercelignore`, `robots.txt`, `api/` or link previews: the app has its own. Every `/design` address sends `noindex`.
- Links always name the file (`juno/index.html#/home`, never `juno/#/home`): the app does not serve a folder's `index.html` on its own.

In the app (`app/next.config.ts`, `app/src/proxy.ts`): `/design` is not sent to a language address, it stays behind the staging gate, and its pages may be shown in a frame on the same site (`X-Frame-Options: SAMEORIGIN`; every other page keeps `DENY`), which the overview needs for its phones.

## Look at it locally

Start the app (`npm run dev` in `app/`) and open http://localhost:3100/design. Opening the files straight from disk does not work, because the pages load each other.

## The old stand-alone site

Until 15.12.2026 the pages were their own Vercel project, `sassygame-design`, linked in `design-options/site`. It is being retired now that the app serves them; until it is removed, this is how it was deployed:

```powershell
cd design-options/site; vercel deploy --prod --yes --global-config C:\Users\Dmitri.MARKIT\.vercel-sassygame --scope sassygame
```

Every page sends `noindex`, and `robots.txt` disallows everything. The site has no passphrase: anyone with the link can open it.

### Link previews

The build puts Open Graph tags and the share picture (`src/og/share.jpg`, the same picture as the app's `app/public/og/share.jpg`) on every page, so a link shared in Telegram, WhatsApp or iMessage shows a card. The overview says "SASSYGAME: design options"; an option's pages name the option and its tagline, never a tool.

Chat apps want absolute addresses, and the site's address stays out of the repository. The build reads it from the environment variable `SG_SITE_URL`, else from `materials/design-site-url.txt` (private, never committed). Without either it prints a warning and uses relative addresses, which some apps ignore.

Telegram keeps the preview it fetched for an address. After a change, send the address to `@WebpageBot` in Telegram and press "Update preview again".

### The project must stay disconnected from Git

This project is deployed from the command line only. It must not be connected to the GitHub repository.

`vercel link` connects the repository on its own when it runs inside a checkout. With the repository connected, every push to `main` builds this project from the repository root. That build has no pages, it becomes the production deployment, and every address of the site answers 404.

To check, and to repair:

```powershell
cd design-options/site; vercel git disconnect --yes --global-config C:\Users\Dmitri.MARKIT\.vercel-sassygame --scope sassygame
```

Then deploy again with the command above. If the folder ever needs linking again, run the disconnect command right after `vercel link`.

## Option F (Vera) is built from a private folder

F uses the owner's reference photos, so its sources are not in this repository:

```
materials/design-f/          private, never committed (all of /materials/ is ignored)
  canvas/                    the frames (Vera*.dc.html) and vera.css, as they are on the design canvas
  img/                       the photos the frames use
  blobs.json                 canvas picture id -> file name in img/
```

The build makes `site/vera/` from it: one page per screen (`F_SCREENS` in `build.py`), the canvas picture addresses turned into `img/...`, and the links between screens from `F_LINKS`. `site/vera/` is ignored by git. Without `materials/design-f/` the build lists F as "on its way" and the rest of the site is unchanged.

To bring a changed frame over from the canvas: download it into `materials/design-f/canvas/`; for a new photo, add the file to `img/` and its canvas id to `blobs.json`. Then build and deploy.

The app build makes `app/public/design/vera/` the same way, with only the pictures the screens use. That copy is committed: the owner agreed on 15.12.2026 that her photos may be in the repository. They are review copies behind the staging gate. Several of her own references are stock photos with watermarks (shown on the tokens board only): before launch, or before any of them is used outside `/design`, they need a licence or a replacement.

## The comment button

`src/hub/feedback.js` puts a white "Kommentaar" pill at the bottom right of every design page (the review bar loads it) and of the overview. Not inside the overview's phones. The words are in Estonian. On a phone (under 700 px) it is a round speech bubble without the word, so it hides less of the screen.

- **On the app itself:** while the site is in review (behind the staging passphrase, or on a developer's computer) the app's site and admin load the same button from `/design/feedback.js` (`app/src/components/site/review-comments.tsx`). The message then says "Osa: Sait" or "Osa: Haldus" and the page's name instead of a design option. Keep `feedback.js` in `app/public/design` while the app uses it (a test checks it is there).

- **Sheet:** Meeldib / Ei meeldi / Muuda (one or none), "Märgi koht lehel", "Mida arvad?", "Sinu nimi" (kept in the browser), "Saada". A hidden field catches robots.
- **Marking a place:** the sheet steps aside, the reviewer taps the place (a whole card or button, else the text or picture under the finger), and a red frame marks it. The comment carries a short label, the text there, a CSS path and the position. On a phone the place is taken when the finger lifts, not on the click: iPhone Safari sends no click for a tap on plain text or a picture, so until 19.12 a tap there did nothing. A finger that moved was scrolling and marks nothing; the click that may follow the tap is dropped, so a tapped link or button is marked, not opened.
- **The link back:** the message ends with "Näita kohta", the page's address with `?sgfb=...`. Opening it scrolls to the place and frames it for a few seconds.
- **Server side, in the app:** `app/src/app/api/design-feedback/route.ts`, with the checks and the message text in `app/src/server/design-feedback.ts` (tests: `app/tests/design-feedback.test.ts`). Same rules as below; the rate limit uses the app's database (30 per 10 minutes per address) and lets comments through when there is no database. Settings: `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in the app's Vercel project (`app/.env.example`).
- **Server side, stand-alone site:** `src/api/feedback.js`, copied to `site/api/` and deployed as a Vercel Function at `/api/feedback`. It takes posts from the site's own pages only, at most 20 000 bytes and 30 comments per 10 minutes per address, and sends plain text to Telegram (`sendMessage`, no formatting, no link preview, 8 s timeout, no retry). It never logs the Telegram address, because the address holds the token. `GET /api/feedback` answers `{"configured": true|false}` and nothing else.
- **Settings** (Vercel project `sassygame-design`, Production; never in a file): `TELEGRAM_BOT_TOKEN`, from BotFather, and `TELEGRAM_CHAT_ID`, the chat the bot writes to. To find the chat id: write to the bot (or add it to a group and write there), open `https://api.telegram.org/bot<token>/getUpdates` and copy the number after `"chat":{"id":` (a group's id starts with `-`). Settings reach a new deployment only: deploy again after changing them. Without them the button says that sending is not set up yet.
- **Secrets on disk:** `vercel link` writes `.env.local` into `site/`. `.vercelignore` (from `src/hub/`) keeps every `.env` file out of the upload; Vercel also skips it by default.

Checked on 15.12.2026: the function against fake requests with Telegram faked (origin, size, empty, robot field, rate limit, message text); the button in a desktop browser at 390 px on F, Tess and Juno (open, mood, mark a place, send, "not set up", the link back) and on the overview. Not checked on a real phone; no real message has been sent yet.

## Add an option made elsewhere

Tess, Cleo and Iris were added this way on 02.12.2026.

1. Put the finished static folder at `src/<id>/`. It needs an `index.html` and relative paths. Leave out notes and anything that names the tool that made it.
2. In `build.py`, give the option an entry in `OPTIONS` with a tagline.
3. Optional, but worth it: add a list to `ROUTES` in `build.py` and name it in the option's `routes`. Each line maps a shared screen name (`home`, `pack`, `play-questions`, `cards`, ...) to that design's own hash route. The reviewer can then pick any screen, and stays on the same screen when switching option.
4. Build and deploy. The build copies the folder, adds the review bar to its `index.html` and lists it on the overview page.

Without a `ROUTES` list the option gets one screen, "Home", and a second one, "Cards", when the build finds the hash route `#/cards` in the folder's pages or scripts.

The review bar follows the hash route of such a design by itself (`ext` in `options.js`), so the screen picker and the links to the other options stay right while the reviewer taps around.

Things to know about the three:

- **Tess** opens in Estonian by default. The screen links carry `?lang=en`, so that all options are compared in English; "Home in Estonian" and "Pack page in Russian" are in its screen list. It shows its age gate before any screen until the visitor confirms once. It registers a service worker under `/tess/` (network first, so a new deploy shows at once).
- **Cleo** keeps the language in memory: choose it on the age gate or in the account.
- **Iris** is the Tess prototype in another look, so it uses the same route list (`'routes': 'TESS'` in `build.py`) and behaves the same: Estonian by default, its own age gate, a service worker under `/iris/`. Both keep their state under the same names in the browser's storage, so on this site the age gate, the language and the progress are shared between the two. Its `sw.js` differs from the file as it came in one place: it no longer clears the offline cache of Tess (`sassygame-press-`), because here both live on one site.

### When the number of options changes

The overview page (`hub/index.html`) is sized for six phones: all six in a row from 2300 px, two rows of three from 1100 px, pairs under that. The zoom steps are worked out for six, so check them again when an option is added or removed. On a screen narrower than 430 px the review bar shows the letters only and the name of the open option.

## The motion layers

Since 03.12.2026 every option carries a second layer of motion, one idea per option so that the five stay five directions:

| Option | Idea | What it adds |
|---|---|---|
| A Mira | Touch | Velvet that keeps the trace of a hand, a candle that flickers and leans, cards dealt with weight, gold foil that follows the finger, a card that tips when pressed. The questions player can be swiped; the old card is thrown. On the reveal both cards lie face down, turn over together and throw sparks. |
| B Juno | Pulse | The light beats like a heart: faster on deeper levels, faster while "Hold to reveal" is held, racing on a match. A touch leaves warmth that lingers and cools. Every new screen arrives on a breath; title words arrive warm. |
| C Tess | Flirt | Ink that blooms into the paper in the player's colour, print that slips out of register, pen doodles (heart, squiggles, a circle round the chosen answer), a kiss stamp and confetti of paper chads on a match, a head shake on a mismatch. |
| D Cleo | Trace | One line of red light: it laps the main card on arrival, races round whatever is pressed, reads the two cards before the reveal and ties a match into a figure of eight. Engravings draw themselves; the lacquer takes a pass of gloss. |
| E Iris | Slip | The silk photo moves like cloth and ripples under a finger; a curtain closes and parts at the hand-over; a veil slips off a card as it turns; petals fall on a match. |

How it is built:

- `src/fx/core.js` is shared (`window.SGFX`): the on/off state, a sleeping draw loop, a full-window canvas that never takes a touch, the pointer, and small helpers. `src/fx/<id>.css` and `<id>.js` hold one option's layer.
- The build copies `src/fx/` to `site/fx/` and adds the tags to the pages of every option that has a `fx/<id>.js` and a `fx/<id>.css`. The address carries the files' time stamp, so a browser never keeps an old layer. Mira's desktop boards get the layer too; the admin board and Juno's still frames do not.
- A layer is additive. It does not change a design's own files: the folders of Tess, Cleo and Iris are still as they came in. It styles the design's classes, draws on its own canvas and adds a few elements of its own. Cleo is a React app, so its layer never changes an element inside `#root`.
- Everything is behind `html.fx-on`, which follows each design's own "less motion" switch (`FX.motion(...)` at the top of each layer): `html.motion-off` in Tess and Iris, `html.calm` in Juno, the saved choice `sassygame_play_animations` in Cleo. Mira had no switch, so its layer adds the same note as Juno and shares its saved choice (`sg-motion`).
- Layers use the single properties `translate`, `rotate` and `scale`, never `transform`, so a design's own transforms stay as they are.
- Inside the overview's phones a layer runs lighter: half the frame rate, a softer canvas, fewer particles (`FX.framed`), and it stops drawing while its phone is off screen.

To add a layer for a new option: write `src/fx/<id>.css` and `src/fx/<id>.js` (both must exist), then build. To take a layer off: delete the two files from `src/fx/` and from `site/fx/`, then build.

Checked in a desktop browser at 390 px and at 1440 px, with motion on and off, and in the overview. Not checked on a real phone.

## The Juno prototype

- `light.js` draws all light in one WebGL layer behind the screens. A screen describes its lights (glow, cone, door, disc) and the engine glides from one description to the next. Lights breathe, drift, warp slightly and lean toward the finger. `Light.pulse(v)` multiplies every light; the motion layer (`fx/juno.js`) uses it for the heartbeat.
- `live.js` holds the screens' lights (`SCENES`) and what each screen does (`BEH`). The screens themselves are cut from the canvas frames by the build (`screens.js`).
- `cards.css` and `cards.js` are the card and the deck: glass faces, a back per pack kind, and deal, throw, tuck, flip, shuffle and tilt. A card's place is five CSS variables; the stylesheet glides between them. The play screens put their words on cards in `live.js` (`table`, `deckOf`, `solo`).
- The screen "Cards: the six decks" is built in `live.js` alone (no canvas frame). The build only lists it.
- Without WebGL the CSS lights of the frames show instead.
- A device that asks for less motion (`prefers-reduced-motion`) gets a still prototype: the page sets the class `calm` on `<html>`. A note at the top says so and lets the reviewer play the motion anyway; the choice is kept in `localStorage` (`sg-motion`).
- The page writes text with `innerHTML` in a few places. All of it is fixed demo text from this folder; nothing a visitor types is ever inserted.
