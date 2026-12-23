import type { Q } from "@/db/client";
import { accessTo, contentCounts, ownedPackIds, recentPlays, type Pack } from "../packs";

// How far a signed-in player is in a pack (My games, Home's "Jätka mängimist"; Maria, 23.12: "all the packs in progress,
// how much is played and how much is left"). The saved position is the index of the card (or scenario) on the table, so it
// is also how many are behind them: the card that is only open is not played yet.

export type Progress = { played: number; total: number; left: number; done: boolean };

export function progressAt(position: number, total: number): Progress {
  const all = Math.max(0, total);
  const played = Math.min(Math.max(0, position), all);
  return { played, total: all, left: all - played, done: all > 0 && played === all };
}

export type PlayInProgress = { pack: Pack; at: Date; progress: Progress };

/**
 * Every pack this person has started and may play in full (free, owned; a tried sample of a paid pack is not a game in
 * progress), the latest first. The ones to continue are those that are not `done`.
 */
export async function startedPlays(db: Q, user: { id: string; isAdmin?: boolean }, limit = 100): Promise<PlayInProgress[]> {
  const [recent, owned] = await Promise.all([recentPlays(db, user.id, limit), ownedPackIds(db, user.id)]);
  const mine = recent.filter((r) => accessTo(r.pack, owned, { admin: user.isAdmin }).full);
  const counts = await contentCounts(db, mine.map((r) => r.pack));
  return mine
    .map((r) => ({ pack: r.pack, at: r.lastPlayedAt, progress: progressAt(r.position, counts.get(r.pack.id) ?? 0) }))
    .filter((r) => r.progress.total > 0);
}

export const unfinished = (plays: readonly PlayInProgress[]) => plays.filter((p) => !p.progress.done);
