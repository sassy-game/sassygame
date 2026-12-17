import { and, eq, gte, inArray, lte, or, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { cards, packs } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import type { I18n } from "@/i18n/field";

// The game card on the home page's wide collage (17.12, option D "photo card"): one real line from the owner's
// published packs, a different one on each visit, so the first screen shows what the game says, not a category name.
// Only a card anyone may already play: from a free pack, or inside a paid pack's free preview (its first cards, as
// accessTo and previewSlice count them). Reloading the page must never hand out what buyers pay for.

/** Card types whose text reads as one line on its own (a choice needs its two options). */
const LINE_TYPES = ["challenge", "task"] as const;
/** Questions start light; from this level on they carry the mood of the first screen. */
const QUESTION_LEVEL = 3;
/** A line this long fits the card at every size it is shown. */
export const LINE_MIN = 12;
export const LINE_MAX = 70;

export type HeroCard = {
  type: "question" | "challenge" | "task";
  /** The card's text in the visitor's language (only cards written in it are picked). */
  line: string;
  pack: { slug: string; title: I18n };
  /** Its place in its pack, "9 / 40". */
  n: number;
  total: number;
};

/** A random line for the home page card in `locale`, or null when no card that anyone may play fits. */
export async function pickHeroCard(db: Q, locale: Locale): Promise<HeroCard | null> {
  const ranked = db
    .select({
      packId: cards.packId,
      type: cards.type,
      level: cards.level,
      body: cards.body,
      n: sql<number>`(row_number() over (partition by ${cards.packId} order by ${cards.position}, ${cards.createdAt}))::int`.as("n"),
      total: sql<number>`(count(*) over (partition by ${cards.packId}))::int`.as("total"),
    })
    .from(cards)
    .innerJoin(packs, eq(packs.id, cards.packId))
    .where(eq(packs.status, "published"))
    .as("ranked");

  const line = sql<string>`btrim(${ranked.body} ->> ${locale}::text)`;
  const [row] = await db
    .select({ type: ranked.type, line, n: ranked.n, total: ranked.total, slug: packs.slug, title: packs.title })
    .from(ranked)
    .innerJoin(packs, eq(packs.id, ranked.packId))
    .where(
      and(
        or(inArray(ranked.type, [...LINE_TYPES]), and(eq(ranked.type, "question"), gte(ranked.level, QUESTION_LEVEL))),
        sql`length(${line}) between ${LINE_MIN} and ${LINE_MAX}`,
        or(eq(packs.priceCents, 0), lte(ranked.n, packs.previewCount)),
      ),
    )
    .orderBy(sql`random()`)
    .limit(1);
  if (!row) return null;
  return { type: row.type as HeroCard["type"], line: row.line, pack: { slug: row.slug, title: row.title }, n: row.n, total: row.total };
}
