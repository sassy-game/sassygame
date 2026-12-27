// Small text helpers for cards and scenarios.

import { EMOJI_EM, emojiAsOne } from "@/lib/emoji";

/** "One rule per line" texts (scenario rules) as a list: trimmed, empty lines dropped. */
export function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/**
 * A scenario's text in one language: the parts it was written in, one after another with an empty line between. The
 * admin writes one text (Maria, 26.12); an older scenario still has a part for each of its steps.
 */
export const scenarioText = (parts: string[]) =>
  parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n\n");

/** A text's paragraphs: an empty line starts a new one, a single line break stays inside. */
export const paragraphs = (text: string) =>
  text
    .split(/\r?\n[^\S\n]*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);

/** Letters in the text's longest word. */
export function longestWord(text: string): number {
  let n = 0;
  for (const word of text.split(/\s+/)) n = Math.max(n, [...word].length);
  return n;
}

/**
 * Manrope's letter widths at weight 500, in em, in groups (measured in the browser, 21.12; Onest's before). Any other
 * small letter is about 0.6 em and any other capital about 0.72. Cyrillic letters like "ж", "ш" and "ю" run wide, so
 * counting letters alone set Russian too large: "Планы" broke in the middle of its button.
 */
const WIDTH_GROUPS: [string, number][] = [
  ["iljI.,'’|  ", 0.28],
  ["!:;-/", 0.34],
  ['frt1"()', 0.44],
  ["гт–", 0.54],
  ["мфыжФ", 0.74],
  ["wшщю—Ы", 0.82],
  ["mMМЖ", 0.9],
  ["WШЩЮ", 0.95],
];
const WIDTHS = new Map(WIDTH_GROUPS.flatMap(([letters, em]) => [...letters].map((c) => [c, em] as const)));

/** A word's width in em of Manrope (a little over rather than under). An emoji is a picture of EMOJI_EM (lib/emoji.ts). */
export function wordEm(word: string): number {
  let em = 0;
  for (const c of emojiAsOne(word, EMOJI_STAND)) em += c === EMOJI_STAND ? EMOJI_EM : (WIDTHS.get(c) ?? (c !== c.toLowerCase() ? 0.72 : 0.6));
  return em;
}

/** A private-use letter standing for one emoji while widths are counted. */
const EMOJI_STAND = "\uE000";

/** The width of the text's widest word, in em. Words joined by a no-break space (see glue) count as one. */
export function widestWord(text: string): number {
  let em = 0;
  for (const word of text.split(/[^\S ]+/)) em = Math.max(em, wordEm(word));
  return em;
}

/**
 * A one-letter word ("Я", "и", "a", "I") is kept on the line of the word after it, with a no-break space, so a large
 * card text never leaves it alone at the end of a line.
 */
export function glue(text: string): string {
  return text.replace(/(?<=^|\s)(\p{L}) (?=\S)/gu, "$1 ");
}

/**
 * How much of the container's width (`cqi`) the text may use for its widest word: a card's text column, or an answer
 * button's content box. A little under 100 for what the width table cannot know (kerning, a letter it guesses).
 */
const ROOM = { card: 92, button: 94 } as const;

/**
 * The largest font size, in % of the container's width (`cqi`: the card, or the button, is a size container), at which the
 * text's widest word still fits on one line. Long compound words ("Küünlavalgusõhtusöök") would otherwise run past the edge
 * or break in the middle.
 */
export function wordFit(text: string, where: keyof typeof ROOM = "card"): string {
  const em = Math.max(0.25, widestWord(text));
  return `${Math.max(4, Math.min(100, ROOM[where] / em)).toFixed(2)}cqi`;
}

/** The inline style that hands wordFit to the CSS (`--fit`, used as a cap on the font size). */
export const fitStyle = (text: string, where: keyof typeof ROOM = "card") => ({ "--fit": wordFit(text, where) }) as React.CSSProperties;

/** The smallest size at which an answer may sit beside the other one; below it the two go one under the other. */
const ANSWER_MIN_PX = 15;

/**
 * The two answers of a choice: both set at one size (from the widest word of either), and the narrowest a button may be
 * with that word at 15 px (`--min`, its padding and border included). A row too narrow for two such buttons puts them
 * one under the other, at full width.
 */
export function answersStyle(a: string, b: string): React.CSSProperties {
  const both = `${a} ${b}`;
  const min = Math.ceil(widestWord(both) * ANSWER_MIN_PX * 1.05);
  return { "--fit": wordFit(both, "button"), "--min": `calc(${min}px + 2rem + 2px)` } as React.CSSProperties;
}

/** How large card text may be set so a long card still fits: s (long text) / m / l (short text). */
export function textSize(text: string): "s" | "m" | "l" {
  const n = text.trim().length;
  if (n <= 60) return "l";
  if (n <= 130) return "m";
  return "s";
}
