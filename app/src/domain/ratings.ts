import { and, count, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { ratings, scenarios } from "@/db/schema";
import type { I18n } from "@/i18n/field";
import { pg } from "./admin/db";
import { cleanComment, COMMENT_MAX } from "./comment-text";

export { cleanComment, COMMENT_MAX };

// Stars after a game (Maria, 18.12): a player taps 1 to 5 on the last card; the admin sees the average per pack and per
// scenario. One rating per player and game, a new tap replaces it (db/schema.ts, ratings).

export type Rater = { userId: string } | { device: string };

const raterKey = (r: Rater) => ("userId" in r ? `u:${r.userId}` : `d:${r.device}`);

/** Saves a player's stars for a deck (`scenarioId` null) or a scenario, replacing their earlier ones. */
export async function rate(db: Q, game: { packId: string; scenarioId: string | null }, rater: Rater, stars: number): Promise<void> {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new Error(`stars out of range: ${stars}`);
  const who = "userId" in rater ? { userId: rater.userId, device: null, rater: raterKey(rater) } : { userId: null, device: rater.device, rater: raterKey(rater) };
  await db
    .insert(ratings)
    .values({ packId: game.packId, scenarioId: game.scenarioId, ...who, stars })
    .onConflictDoUpdate(
      game.scenarioId
        ? { target: [ratings.scenarioId, ratings.rater], targetWhere: sql`${ratings.scenarioId} is not null`, set: { stars, updatedAt: new Date() } }
        : { target: [ratings.packId, ratings.rater], targetWhere: sql`${ratings.scenarioId} is null`, set: { stars, updatedAt: new Date() } },
    );
}

/**
 * Saves the few words a player added after their stars (Maria, 18.12: "if they want, a comment"), replacing earlier
 * ones; null takes them away. They are kept with the stars, so only a player who has rated this game can write, and
 * deleting the account or the pack deletes them too. Gives back the stars they go with; null when the player has no stars
 * for this game.
 */
export async function comment(db: Q, game: { packId: string; scenarioId: string | null }, rater: Rater, text: string | null): Promise<number | null> {
  if (text !== null && (text.length > COMMENT_MAX || cleanComment(text) !== text)) throw new Error("comment not cleaned or too long");
  const mine = eq(ratings.rater, raterKey(rater));
  const where = game.scenarioId ? and(eq(ratings.scenarioId, game.scenarioId), mine) : and(eq(ratings.packId, game.packId), isNull(ratings.scenarioId), mine);
  const rows = await pg(db)
    .update(ratings)
    .set({ comment: text, commentedAt: text ? new Date() : null })
    .where(where)
    .returning({ stars: ratings.stars });
  return rows[0]?.stars ?? null;
}

export type PlayerComment = {
  stars: number;
  text: string;
  at: Date;
  /** The scenario it was about (a Game Room), as written in the admin's language; null for a deck. */
  scenario: I18n | null;
  /** Written by a signed-in player (otherwise from a phone without an account). Never who. */
  withAccount: boolean;
};

/** What players wrote about one pack, newest first (at most `limit`), and how many wrote in all. For its editor only. */
export async function packComments(db: Q, packId: string, limit = 50): Promise<{ total: number; items: PlayerComment[] }> {
  const has = and(eq(ratings.packId, packId), isNotNull(ratings.comment));
  const [rows, [all]] = await Promise.all([
    db
      .select({ stars: ratings.stars, text: ratings.comment, at: ratings.commentedAt, updatedAt: ratings.updatedAt, scenario: scenarios.title, userId: ratings.userId })
      .from(ratings)
      .leftJoin(scenarios, eq(scenarios.id, ratings.scenarioId))
      .where(has)
      .orderBy(desc(ratings.commentedAt))
      .limit(limit),
    db.select({ n: count() }).from(ratings).where(has),
  ]);
  return {
    total: all?.n ?? 0,
    items: rows.map((r) => ({ stars: r.stars, text: r.text ?? "", at: r.at ?? r.updatedAt, scenario: r.scenario ?? null, withAccount: r.userId !== null })),
  };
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

/** Signed-in players a pack needs before its page shows their average (Dim, 20.12). Stars without an account never show. */
export const PUBLIC_SCORE_MIN = 10;

/**
 * The average a pack's page shows: signed-in players' stars only, once PUBLIC_SCORE_MIN of them have rated it (a Game
 * Room: all its scenarios together). `count` is how many players. Null before that.
 */
export async function publicScore(db: Q, packId: string): Promise<Score | null> {
  const [row] = await db
    .select({ sum: sql<number>`coalesce(sum(${ratings.stars}), 0)::int`, n: count(), players: sql<number>`count(distinct ${ratings.userId})::int` })
    .from(ratings)
    .where(and(eq(ratings.packId, packId), isNotNull(ratings.userId)));
  if (!row || row.players < PUBLIC_SCORE_MIN) return null;
  return { average: row.sum / row.n, count: row.players };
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
