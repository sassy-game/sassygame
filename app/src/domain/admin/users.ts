import { and, desc, eq, gt, ilike, inArray, isNotNull, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { entitlements, loginTokens, orders, packs, presents, users } from "@/db/schema";
import { grantPack } from "@/domain/packs";
import { fail, type FormResult } from "./form";
import { containsPattern } from "./orders";

// People: search by e-mail, what they own, giving and taking packs, deleting an account.

export type User = typeof users.$inferSelect;

/** Users whose e-mail contains `q` (any case), newest first; without a search, the ones seen last (docs/design/admin.md 6.11). `id`: that one account alone (a link to it). */
export async function searchUsers(db: Q, q?: string, limit = 50, id?: string) {
  return db
    .select({
      user: users,
      // (written out: drizzle leaves the table name off columns in a one-table select, see codes.ts)
      owned: sql<number>`(select count(*)::int from "entitlements" e where e."user_id" = "users"."id")`,
    })
    .from(users)
    .where(id ? eq(users.id, id) : q ? ilike(users.email, containsPattern(q)) : undefined)
    .orderBy(...(q ? [] : [sql`${users.lastSeenAt} desc nulls last`]), desc(users.createdAt))
    .limit(limit);
}

type Owned = { entitlement: typeof entitlements.$inferSelect; packTitle: typeof packs.$inferSelect.title; packSlug: string; /** The present it came with. */ presentId: string | null };
/** `packTitle` is null for a bundle and for a gift card. */
type UserOrder = { order: typeof orders.$inferSelect; packTitle: typeof packs.$inferSelect.title | null };

/** For a page of users at once (the rows that open in place): each one's packs and orders, newest first. Two queries. */
export async function usersDetails(db: Q, ids: string[]): Promise<Map<string, { owned: Owned[]; orders: UserOrder[] }>> {
  const out = new Map(ids.map((id) => [id, { owned: [] as Owned[], orders: [] as UserOrder[] }]));
  if (!ids.length) return out;
  const [owned, userOrders] = await Promise.all([
    db
      .select({ entitlement: entitlements, packTitle: packs.title, packSlug: packs.slug, presentId: presents.id })
      .from(entitlements)
      .innerJoin(packs, eq(entitlements.packId, packs.id))
      .leftJoin(presents, eq(entitlements.orderId, presents.orderId))
      .where(inArray(entitlements.userId, ids))
      .orderBy(desc(entitlements.createdAt)),
    db
      .select({ order: orders, packTitle: packs.title })
      .from(orders)
      .leftJoin(packs, eq(orders.packId, packs.id))
      .where(inArray(orders.userId, ids))
      .orderBy(desc(orders.createdAt), desc(orders.id)),
  ]);
  for (const o of owned) out.get(o.entitlement.userId)?.owned.push(o);
  for (const o of userOrders) if (o.order.userId) out.get(o.order.userId)?.orders.push(o);
  return out;
}

export async function getUser(db: Q, id: string): Promise<User | null> {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return user ?? null;
}

export async function grantToUser(db: Q, userId: string, packId: string): Promise<FormResult> {
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return fail({ _: "Kasutajat ei leitud." });
  const [p] = await db.select({ id: packs.id }).from(packs).where(eq(packs.id, packId)).limit(1);
  if (!p) return fail({ packId: "Pakki ei leitud." });
  await grantPack(db, userId, packId, "admin");
  return { ok: true, value: undefined, message: "Pakk antud." };
}

export async function revokeFromUser(db: Q, userId: string, packId: string): Promise<void> {
  await db.delete(entitlements).where(and(eq(entitlements.userId, userId), eq(entitlements.packId, packId)));
}

/**
 * Deletes an account: sessions, packs, favourites and plays go with it (cascade), and so do its sign-in tokens.
 * Orders stay with their e-mail (the books need it); their userId becomes null. `confirmEmail` must be the account's address.
 */
export async function deleteUser(db: Q, userId: string, confirmEmail: string): Promise<FormResult<{ email: string }>> {
  const [u] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return fail({ _: "Kasutajat ei leitud." });
  if (confirmEmail.trim().toLowerCase() !== u.email) return fail({ confirmEmail: "Kinnitamiseks kirjuta täpselt selle konto e-posti aadress." });
  const [paying] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.userId, u.id), eq(orders.status, "pending"), isNotNull(orders.providerOrderId), gt(orders.createdAt, new Date(Date.now() - 3_600_000))))
    .limit(1);
  if (paying) return fail({ _: "Sellel kontol on makse praegu pooleli. Proovi tunni aja pärast uuesti." });
  await db.transaction(async (tx) => {
    await tx.delete(loginTokens).where(eq(loginTokens.email, u.email));
    await tx.delete(users).where(eq(users.id, u.id));
  });
  return { ok: true, value: { email: u.email } };
}
