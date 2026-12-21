// Makes the app icons in public/icons from one drawing: the flame S in the middle, on black, with the red light of the
// opening intro behind it (src/components/brand/flame-intro.module.css). Run in app/: `node scripts/icons.mjs`.
//
// Black to the edges on purpose: Android's start screen for the installed app shows the icon on the manifest's black
// background, so a black icon leaves no box around the flame, and the intro then picks up from the same lit flame.
// The S is centred on its outline's middle. sharp comes with Next.js.

import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

/** Same as S_PATH in src/components/brand/logo.tsx (its outline spans x 17.7-86.3, y 4-138). */
const S_PATH =
  "M76 4 C34 8 4 36 24 64 C36 82 60 86 56 106 C52 120 40 130 22 138 C70 134 100 104 80 76 C66 58 42 52 46 34 C50 20 62 10 76 4 Z";
const S_MIDDLE = { x: 52, y: 71 };
const S_HEIGHT = 134;

/**
 * One icon, 512 units square. `s`: the S's height as a share of the icon; `light`: the red light's radius as a share
 * (it fades to black before that, so the edge stays black); `round`: corner radius in units, 0 for a full square.
 */
function icon({ s, light, round }) {
  const k = (s * 512) / S_HEIGHT;
  const x = 256 - S_MIDDLE.x * k;
  const y = 256 - S_MIDDLE.y * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><radialGradient id="l" cx="256" cy="256" r="${light * 512}" gradientUnits="userSpaceOnUse">
<stop offset="0" stop-color="#e0162f" stop-opacity="0.55"/><stop offset="0.45" stop-color="#c8102e" stop-opacity="0.22"/><stop offset="1" stop-color="#3a020c" stop-opacity="0"/>
</radialGradient></defs>
<rect width="512" height="512" rx="${round}" fill="#000"/><rect width="512" height="512" rx="${round}" fill="url(#l)"/>
<path fill="#e0162f" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${k.toFixed(4)})" d="${S_PATH}"/>
</svg>
`;
}

// "any": the browser tab and computers; rounded here, nobody masks it
const any = icon({ s: 0.56, light: 0.46, round: 116 });
// Android masks it to its own shape and may cut up to a fifth from each side, so the S stays well inside
const maskable = icon({ s: 0.46, light: 0.39, round: 0 });
// iPhone rounds the corners itself
const apple = icon({ s: 0.56, light: 0.46, round: 0 });

const dir = new URL("../public/icons/", import.meta.url);
const png = (svg, size, name) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(fileURLToPath(new URL(name, dir)));

await writeFile(new URL("icon.svg", dir), any.replace(/\n/g, ""));
await Promise.all([
  png(any, 512, "icon-512.png"),
  png(any, 192, "icon-192.png"),
  png(any, 48, "favicon-48.png"),
  png(maskable, 512, "maskable-512.png"),
  png(apple, 180, "apple-touch-icon.png"),
]);
console.log("icons written to public/icons");
