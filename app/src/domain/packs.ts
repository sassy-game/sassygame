import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { cards, entitlements, favourites, packs, plays, scenarios } from "@/db/schema";
import { KINDS_OF_WORLD, type World } from "./game-kinds";

// Reading packs and deciding who may play what. Shared by the store, the players and the account pages.

export type Pack = typeof packs.$inferSelect;
export type Card = typeof cards.$inferSelect;
export type Scenario = typeof scenarios.$inferSelect;

/** Published packs, featured first, then by position. Optionally one world. */
export async function listPublishedPacks(db: Q, opts: { world?: World } = {}): Promise<Pack[]> {
  const where = opts.world
    ? and(eq(packs.status, "published"), inArray(packs.kind, KINDS_OF_WORLD[opts.world]))
    : eq(packs.status, "published");
  return db.select().from(packs).where(where).orderBy(desc(packs.featured), asc(packs.position), asc(packs.createdAt));
}

/** A pack by slug. Drafts and archived packs only when `includeHidden` (admin preview). */
export async function getPackBySlug(db: Q, slug: string, opts: { includeHidden?: boolean } = {}): Promise<Pack | null> {
  const [row] = await db.select().from(packs).where(eq(packs.slug, slug)).limit(1);
  if (!row) return null;
  if (row.status !== "published" && !opts.includeHidden) return null;
  return row;
}

/**
 * A pack someone may open: published ones for everyone, archived ones for those who own them (archiving hides a pack
 * from the store, not from its buyers), drafts only for admins.
 */
export async function getPlayablePack(db: Q, slug: string, user: { id: string; isAdmin?: boolean } | null | undefined): Promise<Pack | null> {
  const pack = await getPackBySlug(db, slug, { includeHidden: true });
  if (!pack) return null;
  if (pack.status === "published" || user?.isAdmin) return pack;
  if (pack.status === "archived" && user && (await ownedPackIds(db, user.id)).has(pack.id)) return pack;
  return null;
}

/** The packs a person owns that they can still play (published, or archived after they bought it), in store order. */
export async function ownedPacks(db: Q, userId: string): Promise<Pack[]> {
  return (
    await db
      .select({ pack: packs })
      .from(entitlements)
      .innerJoin(packs, eq(entitlements.packId, packs.id))
      .where(and(eq(entitlements.userId, userId), inArray(packs.status, ["published", "archived"])))
      .orderBy(desc(packs.featured), asc(packs.position), asc(packs.createdAt))
  ).map((r) => r.pack);
}

export async function cardsOf(db: Q, packId: string): Promise<Card[]> {
  return db.select().from(cards).where(eq(cards.packId, packId)).orderBy(asc(cards.position), asc(cards.createdAt));
}

/** A scenario players can see: one with an Estonian title (a new one in the admin has none yet). */
export const scenarioReady = sql`coalesce(${scenarios.title}->>'et', '') <> ''`;

export async function scenariosOf(db: Q, packId: string): Promise<Scenario[]> {
  return db.select().from(scenarios).where(and(eq(scenarios.packId, packId), scenarioReady)).orderBy(asc(scenarios.position), asc(scenarios.createdAt));
}

/** How many cards (or, for a GAME ROOM collection, ready scenarios) each of these packs holds. */
export async function contentCounts(db: Q, list: Pick<Pack, "id" | "kind">[]): Promise<Map<string, number>> {
  const result = new Map<string, number>(list.map((p) => [p.id, 0]));
  const cardPacks = list.filter((p) => p.kind !== "scenarios").map((p) => p.id);
  const scenarioPacks = list.filter((p) => p.kind === "scenarios").map((p) => p.id);
  const [c, s] = await Promise.all([
    cardPacks.length
      ? db.select({ id: cards.packId, n: sql<number>`count(*)::int` }).from(cards).where(inArray(cards.packId, cardPacks)).groupBy(cards.packId)
      : [],
    scenarioPacks.length
      ? db
          .select({ id: scenarios.packId, n: sql<number>`count(*)::int` })
          .from(scenarios)
          .where(and(inArray(scenarios.packId, scenarioPacks), scenarioReady))
          .groupBy(scenarios.packId)
      : [],
  ]);
  for (const row of [...c, ...s]) result.set(row.id, Number(row.n));
  return result;
}

export async function ownedPackIds(db: Q, userId: string | null | undefined): Promise<Set<string>> {
  if (!userId) return new Set();
  const rows = await db.select({ packId: entitlements.packId }).from(entitlements).where(eq(entitlements.userId, userId));
  return new Set(rows.map((r) => r.packId));
}

export async function favouritePackIds(db: Q, userId: string | null | undefined): Promise<Set<string>> {
  if (!userId) return new Set();
  const rows = await db.select({ packId: favourites.packId }).from(favourites).where(eq(favourites.userId, userId));
  return new Set(rows.map((r) => r.packId));
}

export type Access =
  /** Free pack, owned, or admin: everything. */
  | { full: true }
  /** Not owned: the first `previewCount` cards (or scenarios) only. */
  | { full: false; preview: number };

/** What a person may play of a pack. Free packs need no account; paid ones need the entitlement. */
export function accessTo(pack: Pick<Pack, "id" | "priceCents" | "previewCount">, owned: Set<string>, opts: { admin?: boolean } = {}): Access {
  if (pack.priceCents === 0 || owned.has(pack.id) || opts.admin) return { full: true };
  return { full: false, preview: Math.max(0, pack.previewCount) };
}

/** Grants a pack (purchase, admin gift or free claim). Idempotent. */
export async function grantPack(db: Q, userId: string, packId: string, source: "purchase" | "free" | "admin", orderId?: string): Promise<void> {
  await db.insert(entitlements).values({ userId, packId, source, orderId: orderId ?? null }).onConflictDoNothing();
}

/** Remembers where a person is in a pack ("continue" and "recently played"). */
export async function savePlay(db: Q, userId: string, packId: string, position: number, now = new Date()): Promise<void> {
  await db
    .insert(plays)
    .values({ userId, packId, position, lastPlayedAt: now })
    .onConflictDoUpdate({ target: [plays.userId, plays.packId], set: { position, lastPlayedAt: now } });
}

export async function recentPlays(db: Q, userId: string, limit = 6) {
  return db
    .select({ pack: packs, position: plays.position, lastPlayedAt: plays.lastPlayedAt })
    .from(plays)
    .innerJoin(packs, eq(plays.packId, packs.id))
    .where(
      and(
        eq(plays.userId, userId),
        or(
          eq(packs.status, "published"),
          and(eq(packs.status, "archived"), sql`exists (select 1 from ${entitlements} where ${entitlements.userId} = ${userId} and ${entitlements.packId} = ${packs.id})`),
        ),
      ),
    )
    .orderBy(desc(plays.lastPlayedAt))
    .limit(limit);
}
