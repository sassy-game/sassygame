import { parseScores, parseTally, type Scores, type Tally } from "./scoring";

// What a player keeps on the phone for one pack (localStorage "sg.play.<slug>"). Signed-in players also save the
// position on the server; scores and the surprise seed live only here.

export type SavedGame = {
  /** Index of the next card to show (SURPRISE: how many cards were drawn). */
  p?: number;
  /** THIS OR THAT */
  tally?: Tally;
  /** GUESS */
  scores?: Scores;
  /** SURPRISE: the deck's shuffle seed. */
  seed?: number;
};

export const savedGameKey = (slug: string) => `sg.play.${slug}`;

/** Reads a saved game back, dropping whatever is missing or malformed. */
export function parseSavedGame(json: string | null | undefined): SavedGame {
  if (!json) return {};
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return {};
  }
  if (typeof v !== "object" || v === null || Array.isArray(v)) return {};
  const raw = v as Record<string, unknown>;
  const out: SavedGame = {};
  if (Number.isInteger(raw.p) && (raw.p as number) >= 0) out.p = raw.p as number;
  const tally = parseTally(raw.tally);
  if (tally) out.tally = tally;
  const scores = parseScores(raw.scores);
  if (scores) out.scores = scores;
  if (Number.isInteger(raw.seed) && (raw.seed as number) >= 0 && (raw.seed as number) < 4294967296) out.seed = raw.seed as number;
  return out;
}
