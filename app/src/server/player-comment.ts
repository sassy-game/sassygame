// A player's few words after the stars, on their way to the team's Telegram as well as the pack's editor (Maria and
// Dim, 20.12). In Estonian, like the other messages there. Never who wrote it: only whether they had an account.

export type PlayerCommentNote = {
  /** The pack's title (Estonian). */
  pack: string;
  /** A Game Room scenario's title (Estonian); null for a deck. */
  scenario: string | null;
  stars: number;
  text: string;
  withAccount: boolean;
};

export function playerCommentMessage(c: PlayerCommentNote): string {
  const stars = Math.min(5, Math.max(1, Math.round(c.stars)));
  return [
    "⭐ Mängija kommentaar",
    `Pakk: ${c.pack}`,
    ...(c.scenario ? [`Stsenaarium: ${c.scenario}`] : []),
    `Hinnang: ${"★".repeat(stars)}${"☆".repeat(5 - stars)} (${stars}/5)`,
    "",
    c.text,
    "",
    c.withAccount ? "Kirjutas sisse loginud mängija." : "Kirjutas mängija ilma kontota.",
  ].join("\n");
}
