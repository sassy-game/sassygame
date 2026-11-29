// Pass-and-play on one phone: who holds it for each card.

/** 0 = the first partner, 1 = the second. */
export type Partner = 0 | 1;

export const other = (p: Partner): Partner => (p === 0 ? 1 : 0);

/** Partners take turns card by card, the first partner starts. */
export const turnOf = (index: number): Partner => (Math.abs(Math.floor(index)) % 2 === 0 ? 0 : 1);

/** GUESS: the answerer alternates every card; the other partner guesses. */
export function guessRoles(index: number): { answerer: Partner; guesser: Partner } {
  const answerer = turnOf(index);
  return { answerer, guesser: other(answerer) };
}
