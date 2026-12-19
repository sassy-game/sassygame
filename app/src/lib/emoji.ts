// Emoji in the owner's texts are shown as Noto's pictures (public/emoji), so a card looks the same on an iPhone, an
// Android phone and a computer (Maria, 18.12: "the visual is the same on all devices"). A web font cannot do it: Safari
// cannot draw Noto's colour font. Only a few code point patterns are needed, all in the JS engine's Unicode tables.
// Flags are left to the device (the picture set has none).

const PIC = String.raw`\p{Extended_Pictographic}`;
const MOD = String.raw`\p{Emoji_Modifier}`;
/** One emoji inside a sequence: a picture character, maybe asked to be an emoji (FE0F) or given a skin tone. */
const PIECE = `${PIC}(?:\\uFE0F|${MOD})?`;

/**
 * An emoji as the reader sees it, longest first. Groups: 1 = a flag (kept as text), 2 = an emoji shown as a picture.
 * A character that is text by default (©, ☀) is a picture only when the text asks for it (FE0F) or gives it a skin
 * tone; the plain heart ❤ is the one exception, as most phones show it red.
 */
const PATTERN =
  String.raw`(\p{Regional_Indicator}{2}|\u{1F3F4}[\u{E0020}-\u{E007F}]+)` +
  `|([#*0-9]\\uFE0F?\\u20E3` +
  `|${PIECE}(?:\\u200D${PIECE})+` +
  `|\\p{Emoji_Presentation}${MOD}?` +
  `|${PIC}(?:\\uFE0F|${MOD})` +
  `|\\u2764)`;

export type TextPiece = { text: string } | { emoji: string; file: string };

/** The text in pieces: plain text and emoji (with the picture's file name). Text without emoji is one piece. */
export function splitEmoji(text: string): TextPiece[] {
  const pieces: TextPiece[] = [];
  let at = 0;
  for (const m of text.matchAll(new RegExp(PATTERN, "gu"))) {
    if (m[2] === undefined) continue;
    if (m.index > at) pieces.push({ text: text.slice(at, m.index) });
    pieces.push({ emoji: m[2], file: emojiFile(m[2]) });
    at = m.index + m[0].length;
  }
  if (at < text.length || !pieces.length) pieces.push({ text: text.slice(at) });
  return pieces;
}

/** Whether the text holds an emoji the site shows as a picture. */
export function hasEmoji(text: string): boolean {
  return splitEmoji(text).some((p) => "emoji" in p);
}

/**
 * The picture's name in public/emoji, as Noto names them: the code points in lower-case hex of at least four digits,
 * joined by "_", without FE0F ("2764_200d_1f525", "00a9").
 */
export function emojiFile(emoji: string): string {
  return [...emoji]
    .map((c) => c.codePointAt(0)!)
    .filter((cp) => cp !== 0xfe0f)
    .map((cp) => cp.toString(16).padStart(4, "0"))
    .join("_");
}

export const emojiSrc = (file: string) => `/emoji/${file}.webp`;

/** Every emoji counts as this many em when fitting a card's text (the picture is 1.2 em wide plus a little room). */
export const EMOJI_EM = 1.3;

/** The text with every emoji as one stand-in letter, for counting widths (a family emoji is 7 code points). */
export function emojiAsOne(text: string, stand: string): string {
  return splitEmoji(text)
    .map((p) => ("emoji" in p ? stand : p.text))
    .join("");
}
