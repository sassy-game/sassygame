import { count, eq, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { ratings } from "@/db/schema";

// Stars after a game (Maria, 18.12): a player taps 1 to 5 on the last card; the admin sees the average per pack and per
// scenario. One rating per player and game, a new tap replaces it (db/schema.ts, ratings).

export type Rater = { userId: string } | { device: string };

/** Saves a player's stars for a deck (`scenarioId` null) or a scenario, replacing their earlier ones. */
export async function rate(db: Q, game: { packId: string; scenarioId: string | null }, rater: Rater, stars: number): Promise<void> {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new Error(`stars out of range: ${stars}`);
  const who = "userId" in rater ? { userId: rater.userId, device: null, rater: `u:${rater.userId}` } : { userId: null, device: rater.device, rater: `d:${rater.device}` };
  await db
    .insert(ratings)
    .values({ packId: game.packId, scenarioId: game.scenarioId, ...who, stars })
    .onConflictDoUpdate(
      game.scenarioId
        ? { target: [ratings.scenarioId, ratings.rater], targetWhere: sql`${ratings.scenarioId} is not null`, set: { stars, updatedAt: new Date() } }
        : { target: [ratings.packId, ratings.rater], targetWhere: sql`${ratings.scenarioId} is null`, set: { stars, updatedAt: new Date() } },
    );
}

export type Score = { average: number; count: number };

const scoreOf = (sum: number, n: number): Score => ({ average: n ? sum / n : 0, count: n });

/** Every pack's score over all its ratings (a Game Room: all its scenarios together). Packs without ratings are left out. */
export async function packScores(db: Q): Promise<Map<string, Score>> {
  const rows = await db
    .select({ packId: ratings.packId, sum: sql<number>`sum(${ratings.stars})::int`, n: count() })
    .from(ratings)
    .groupBy(ratings.packId);
  return new Map(rows.map((r) => [r.packId, scoreOf(r.sum, r.n)]));
}

export type PackRating = Score & {
  /** How many players gave 1, 2, 3, 4 and 5 stars (index 0 = one star). */
  spread: [number, number, number, number, number];
  /** A Game Room's score per scenario. */
  scenarios: Map<string, Score>;
};

/** One pack's ratings for its editor: the score, how the stars spread, and each scenario's score. */
export async function packRating(db: Q, packId: string): Promise<PackRating> {
  const rows = await db
    .select({ scenarioId: ratings.scenarioId, stars: ratings.stars, n: count() })
    .from(ratings)
    .where(eq(ratings.packId, packId))
    .groupBy(ratings.scenarioId, ratings.stars);
  const spread: PackRating["spread"] = [0, 0, 0, 0, 0];
  const per = new Map<string, { sum: number; n: number }>();
  let sum = 0;
  let n = 0;
  for (const r of rows) {
    spread[r.stars - 1] += r.n;
    sum += r.stars * r.n;
    n += r.n;
    if (r.scenarioId) {
      const s = per.get(r.scenarioId) ?? { sum: 0, n: 0 };
      s.sum += r.stars * r.n;
      s.n += r.n;
      per.set(r.scenarioId, s);
    }
  }
  return { ...scoreOf(sum, n), spread, scenarios: new Map([...per].map(([id, s]) => [id, scoreOf(s.sum, s.n)])) };
}

/** "4,6": an average for people, with a decimal comma (Estonian and Russian; English pages use a point). */
export function averageText(average: number, locale: "et" | "en" | "ru" = "et"): string {
  return average.toLocaleString(locale === "en" ? "en-GB" : locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
