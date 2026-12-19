// The few words a player can add after the stars (domain/ratings.ts): the limit and the clean-up, shared by the
// field on the phone and the server, so both keep the same text.

/** The most a player can write after the stars (the field stops there too). */
export const COMMENT_MAX = 500;

/** A player's few words as kept: line ends made one kind, no control characters, no runs of empty lines, trimmed. Null when nothing is left. */
export function cleanComment(text: string): string | null {
  const t = text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, (c) => (c === "\t" ? " " : ""))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return t || null;
}
