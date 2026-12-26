// Makes the pictures the e-mails show (public/mail): the photos of public/photos cut to a letter's two shapes, as JPEG
// because some mail programs cannot show WebP, and with the dark fade drawn into the picture because no mail program
// knows CSS masks. Run by hand after a photo in public/photos changes: node scripts/mail-pictures.mjs
//   top/<name>.jpg   780 x 660: across the top of a letter (shown at 390 x 330), out of the black at its top and gone at its foot
//   card/<name>.jpg  376 x 516: a pack's card (shown at 188 x 258), dark at its foot, where its title stands
//   logo.png         the flame and the wordmark, white on see-through (shown at 160 x 22)
//   logo-white.png   the same with a white flame, for the red gift card
// `sharp` comes with Next (it is Next's own image tool), so nothing extra is installed for this.
import { mkdirSync, readdirSync } from "node:fs";
import sharp from "sharp";

const PHOTOS = "public/photos";
const OUT = "public/mail";
for (const d of ["top", "card"]) mkdirSync(`${OUT}/${d}`, { recursive: true });

/** Where the subject sits, in per cent (components/photo/photos.ts FOCUS; the middle when not listed). */
const FOCUS = {
  "red-kiss": [38, 30], silk: [48, 45], "red-hands": [55, 45], "rope-wrists": [56, 50], silhouettes: [50, 38], hand: [40, 55],
  "profile-left": [30, 25], "profile-right": [70, 25], "blindfold-coat": [50, 25], masquerade: [50, 30], neck: [50, 30],
  closeness: [50, 18], foreheads: [50, 30],
};

const shade = (w, h, stops) =>
  Buffer.from(
    `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stops
      .map(([at, o]) => `<stop offset="${at}" stop-color="#000" stop-opacity="${o}"/>`)
      .join("")}</linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`,
  );

/** The photo cut to w x h the way CSS object-fit: cover with object-position does it. */
async function cover(file, w, h, [fx, fy]) {
  const { width, height } = await sharp(file).metadata();
  const scale = Math.max(w / width, h / height);
  const [rw, rh] = [Math.max(w, Math.round(width * scale)), Math.max(h, Math.round(height * scale))];
  return sharp(file)
    .resize(rw, rh)
    .extract({ left: Math.round(((rw - w) * fx) / 100), top: Math.round(((rh - h) * fy) / 100), width: w, height: h })
    .toBuffer();
}

const names = readdirSync(PHOTOS)
  .filter((f) => /^[a-z-]+\.webp$/.test(f) && !f.includes("-wide"))
  .map((f) => f.replace(".webp", ""));

await Promise.all(
  names.map(async (name) => {
    const file = `${PHOTOS}/${name}.webp`;
    const at = FOCUS[name] ?? [50, 50];
    const top = shade(780, 660, [[0, 1], [0.03, 0.94], [0.24, 0], [0.52, 0], [0.98, 1], [1, 1]]);
    const card = shade(376, 516, [[0, 0], [0.5, 0], [1, 0.82]]);
    await sharp(await cover(file, 780, 660, at)).composite([{ input: top }]).jpeg({ quality: 76, mozjpeg: true }).toFile(`${OUT}/top/${name}.jpg`);
    await sharp(await cover(file, 376, 516, at)).composite([{ input: card }]).jpeg({ quality: 78, mozjpeg: true }).toFile(`${OUT}/card/${name}.jpg`);
  }),
);

// the logo at three times its size (components/brand/logo.tsx: the flame as tall as the letters, 0.3 of the height apart)
const H = 66;
const S_PATH = "M76 4 C34 8 4 36 24 64 C36 82 60 86 56 106 C52 120 40 130 22 138 C70 134 100 104 80 76 C66 58 42 52 46 34 C50 20 62 10 76 4 Z";
const flameW = Math.round(H * (104 / 140));
const wordW = Math.round((H * 795) / 128);
const lift = Math.round(H / 8);
const gap = Math.round(H * 0.3);
const flame = (fill) => Buffer.from(`<svg width="${flameW}" height="${H}" viewBox="0 0 104 140" xmlns="http://www.w3.org/2000/svg"><path fill="${fill}" d="${S_PATH}"/></svg>`);
const word = await sharp("public/brand/sassygame-wordmark.webp").resize(wordW, H).png().toBuffer();
for (const [name, fill] of [["logo", "#e0162f"], ["logo-white", "#ffffff"]])
  await sharp({ create: { width: flameW + gap + wordW, height: H + lift, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: flame(fill), left: 0, top: 0 }, { input: word, left: flameW + gap, top: lift }])
    .png({ compressionLevel: 9 })
    .toFile(`${OUT}/${name}.png`);
const logo = await sharp(`${OUT}/logo.png`).metadata();
console.log(`${names.length} photos, logo ${logo.width} x ${logo.height}`);
