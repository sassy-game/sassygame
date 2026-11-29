import { and, desc, eq, ilike, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { entitlements, loginTokens, orders, packs, users } from "@/db/schema";
import { grantPack } from "@/domain/packs";
import { fail, type FormResult } from "./form";
import { containsPattern } from "./orders";

// People: search by e-mail, what they own, giving and taking packs, deleting an account.

export type User = typeof users.$inferSelect;

/** Users whose e-mail contains `q` (any case), newest first; the newest ones without a search. */
export async function searchUsers(db: Q, q?: string, limit = 50) {
  return db
    .select({
      user: users,
      // (written out: drizzle leaves the table name off columns in a one-table select, see codes.ts)
      owned: sql<number>`(select count(*)::int from "entitlements" e where e."user_id" = "users"."id")`,
    })
    .from(users)
    .where(q ? ilike(users.email, containsPattern(q)) : undefined)
    .orderBy(desc(users.createdAt))
    .limit(limit);
}

export async function getUserDetail(db: Q, id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) return null;
  const owned = await db
    .select({ entitlement: entitlements, packTitle: packs.title, packSlug: packs.slug })
    .from(entitlements)
    .innerJoin(packs, eq(entitlements.packId, packs.id))
    .where(eq(entitlements.userId, id))
    .orderBy(desc(entitlements.createdAt));
  const userOrders = await db
    .select({ order: orders, packTitle: packs.title })
    .from(orders)
    .innerJoin(packs, eq(orders.packId, packs.id))
    .where(eq(orders.userId, id))
    .orderBy(desc(orders.createdAt))
    .limit(100);
  return { user, owned, orders: userOrders };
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
  await db.transaction(async (tx) => {
    await tx.delete(loginTokens).where(eq(loginTokens.email, u.email));
    await tx.delete(users).where(eq(users.id, u.id));
  });
  return { ok: true, value: { email: u.email } };
}
