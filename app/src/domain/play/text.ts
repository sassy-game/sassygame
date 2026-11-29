// Small text helpers for cards and scenarios.

/** "One rule per line" texts (scenario rules) as a list: trimmed, empty lines dropped. */
export function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Letters in the text's longest word. */
export function longestWord(text: string): number {
  let n = 0;
  for (const word of text.split(/\s+/)) n = Math.max(n, [...word].length);
  return n;
}

/**
 * Where text is set, for wordFit: on a card (display font, about 0.5 em a letter, the text column is about 84 % of the card)
 * or in an answer button (UI font, semibold, about 0.6 em a letter, the whole content box).
 */
const FIT = {
  card: { room: 84, em: 0.54 },
  button: { room: 98, em: 0.6 },
} as const;

/**
 * The largest font size, in % of the container's width (`cqi`: the card, or the button, is a size container), at which the
 * text's longest word still fits on one line. Long compound words ("Küünlavalgusõhtusöök") would otherwise run past the edge
 * or break in the middle.
 */
export function wordFit(text: string, where: keyof typeof FIT = "card"): string {
  const n = Math.max(1, longestWord(text));
  const { room, em } = FIT[where];
  return `${Math.max(4, Math.min(100, room / (em * n))).toFixed(2)}cqi`;
}

/** The inline style that hands wordFit to the CSS (`--fit`, used as a cap on the font size). */
export const fitStyle = (text: string, where: keyof typeof FIT = "card") => ({ "--fit": wordFit(text, where) }) as React.CSSProperties;

/** How large card text may be set so a long card still fits: s (long text) / m / l (short text). */
export function textSize(text: string): "s" | "m" | "l" {
  const n = text.trim().length;
  if (n <= 60) return "l";
  if (n <= 130) return "m";
  return "s";
}
