// Small text helpers for cards and scenarios.

/** "One rule per line" texts (scenario rules) as a list: trimmed, empty lines dropped. */
export function lines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** How large card text may be set so a long card still fits: s (long text) / m / l (short text). */
export function textSize(text: string): "s" | "m" | "l" {
  const n = text.trim().length;
  if (n <= 60) return "l";
  if (n <= 130) return "m";
  return "s";
}
