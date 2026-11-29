import type { Partner } from "./turns";

// Scores of THIS OR THAT (matches) and GUESS (a point per right guess). Kept on the phone only.

export type Choice = "a" | "b";
export const isChoice = (v: unknown): v is Choice => v === "a" || v === "b";

/** THIS OR THAT: how many rounds you agreed on. */
export type Tally = { matches: number; rounds: number };
export const emptyTally = (): Tally => ({ matches: 0, rounds: 0 });

export const isMatch = (first: Choice, second: Choice) => first === second;

export function addRound(tally: Tally, first: Choice, second: Choice): Tally {
  return { matches: tally.matches + (isMatch(first, second) ? 1 : 0), rounds: tally.rounds + 1 };
}

/** GUESS: points of the first and the second partner. */
export type Scores = [number, number];
export const emptyScores = (): Scores => [0, 0];

/** A right guess earns the guesser a point; a wrong one changes nothing. */
export function scoreGuess(scores: Scores, guesser: Partner, right: boolean): Scores {
  if (!right) return scores;
  const next: Scores = [scores[0], scores[1]];
  next[guesser] += 1;
  return next;
}

/** Who has more points, or null on a tie. */
export function leader(scores: Scores): Partner | null {
  if (scores[0] === scores[1]) return null;
  return scores[0] > scores[1] ? 0 : 1;
}

/** Reads saved scores back from storage, or null when they are not a valid pair of counts. */
export function parseScores(v: unknown): Scores | null {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const [a, b] = v;
  return Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 ? [a, b] : null;
}

export function parseTally(v: unknown): Tally | null {
  if (typeof v !== "object" || v === null) return null;
  const { matches, rounds } = v as Record<string, unknown>;
  if (!Number.isInteger(matches) || !Number.isInteger(rounds)) return null;
  const m = matches as number;
  const r = rounds as number;
  return m >= 0 && r >= m ? { matches: m, rounds: r } : null;
}
