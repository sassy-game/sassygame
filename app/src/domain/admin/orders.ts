import { and, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { creators, entitlements, orderStatusEnum, orders, packs, users } from "@/db/schema";
import { grantPack } from "@/domain/packs";
import { fail, type FormResult } from "./form";
import { pg } from "./db";

// Orders: the list, marking one refunded and granting its pack by hand.

export type Order = typeof orders.$inferSelect;
export type OrderStatus = Order["status"];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Ootel",
  paid: "Makstud",
  failed: "Ebaõnnestunud",
  cancelled: "Katkestatud",
  refunded: "Tagastatud",
};

export const orderFilterSchema = z.object({
  status: z.enum(orderStatusEnum.enumValues).optional().catch(undefined),
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .catch(undefined)
    .transform((v) => v || undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});
export type OrderFilter = z.output<typeof orderFilterSchema>;

/** A LIKE pattern that matches `q` literally anywhere. */
export const containsPattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const ORDERS_PER_PAGE = 50;

/** Orders, newest first, by status and by e-mail or reference (contains, any case). One page plus whether there is more. */
export async function listOrders(db: Q, filter: Partial<OrderFilter> = {}) {
  const where: SQL[] = [];
  if (filter.status) where.push(eq(orders.status, filter.status));
  if (filter.q) where.push(or(ilike(orders.email, containsPattern(filter.q)), ilike(orders.reference, containsPattern(filter.q)))!);
  const page = filter.page ?? 1;
  const rows = await db
    .select({ order: orders, packTitle: packs.title, packSlug: packs.slug, creatorName: creators.name })
    .from(orders)
    .innerJoin(packs, eq(orders.packId, packs.id))
    .leftJoin(creators, eq(orders.creatorId, creators.id))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(ORDERS_PER_PAGE + 1)
    .offset((page - 1) * ORDERS_PER_PAGE);
  const shown = rows.slice(0, ORDERS_PER_PAGE);
  return { rows: await withAccounts(db, shown), more: rows.length > ORDERS_PER_PAGE, page };
}

/**
 * Each order with its account (as `orderOwner` finds it) and that account's hold on the order's pack, for the row that
 * opens in place: two queries for the whole page.
 */
async function withAccounts<T extends { order: Order }>(db: Q, rows: T[]) {
  const ids = [...new Set(rows.flatMap((r) => (r.order.userId ? [r.order.userId] : [])))];
  const emails = [...new Set(rows.flatMap((r) => (r.order.userId ? [] : [r.order.email])))];
  const who = [...(ids.length ? [inArray(users.id, ids)] : []), ...(emails.length ? [inArray(users.email, emails)] : [])];
  const found = who.length ? await db.select({ id: users.id, email: users.email }).from(users).where(or(...who)) : [];
  const byId = new Map(found.map((u) => [u.id, u]));
  const byEmail = new Map(found.map((u) => [u.email, u]));
  const ownerOf = (o: Order) => (o.userId ? byId.get(o.userId) : byEmail.get(o.email)) ?? null;
  const owners = [...new Set(rows.flatMap((r) => ownerOf(r.order)?.id ?? []))];
  const held = owners.length
    ? await db
        .select({ userId: entitlements.userId, packId: entitlements.packId, source: entitlements.source })
        .from(entitlements)
        .where(and(inArray(entitlements.userId, owners), inArray(entitlements.packId, [...new Set(rows.map((r) => r.order.packId))])))
    : [];
  const holds = new Map(held.map((e) => [`${e.userId}:${e.packId}`, e.source]));
  return rows.map((r) => {
    const owner = ownerOf(r.order);
    return { ...r, owner, owned: owner ? (holds.get(`${owner.id}:${r.order.packId}`) ?? null) : null };
  });
}

export async function getOrder(db: Q, id: string) {
  const [row] = await db
    .select({ order: orders, packTitle: packs.title, packSlug: packs.slug, creatorName: creators.name })
    .from(orders)
    .innerJoin(packs, eq(orders.packId, packs.id))
    .leftJoin(creators, eq(orders.creatorId, creators.id))
    .where(eq(orders.id, id))
    .limit(1);
  if (!row) return null;
  const owner = await orderOwner(db, row.order);
  const [owned] = owner
    ? await db
        .select()
        .from(entitlements)
        .where(and(eq(entitlements.userId, owner.id), eq(entitlements.packId, row.order.packId)))
        .limit(1)
    : [];
  return { ...row, owner, entitlement: owned ?? null };
}

/** The account an order belongs to: its user, or (the account was made again) the user with its e-mail. */
async function orderOwner(db: Q, order: Pick<Order, "userId" | "email">) {
  const where = order.userId ? eq(users.id, order.userId) : eq(users.email, order.email);
  const [u] = await db.select({ id: users.id, email: users.email }).from(users).where(where).limit(1);
  return u ?? null;
}

/**
 * Marks a paid order refunded and takes the pack away again: the entitlement this order (or a purchase) gave. A pack
 * the admin gave by hand stays. The money itself is refunded in Montonio.
 */
export async function refundOrder(db: Q, orderId: string, now = new Date()): Promise<FormResult<{ removed: boolean }>> {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update").limit(1);
    if (!order) return fail({ _: "Tellimust ei leitud." });
    if (order.status !== "paid") return fail({ _: "Tagastatuks saab märkida ainult makstud tellimuse." });
    await tx.update(orders).set({ status: "refunded", updatedAt: now }).where(eq(orders.id, orderId));
    let removed = false;
    const owner = await orderOwner(tx, order);
    if (owner) {
      const gone = await pg(tx)
        .delete(entitlements)
        .where(
          and(
            eq(entitlements.userId, owner.id),
            eq(entitlements.packId, order.packId),
            or(eq(entitlements.orderId, order.id), eq(entitlements.source, "purchase")),
          ),
        )
        .returning({ packId: entitlements.packId });
      removed = gone.length > 0;
    }
    return { ok: true as const, value: { removed }, message: removed ? "Märgitud tagastatuks, pakk võeti ära." : "Märgitud tagastatuks." };
  });
}

/** Gives the order's pack to the order's account by hand (source "admin"), e.g. when a payment arrived but the order did not update. */
export async function grantOrderPack(db: Q, orderId: string): Promise<FormResult> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return fail({ _: "Tellimust ei leitud." });
  const owner = await orderOwner(db, order);
  if (!owner) return fail({ _: "Selle tellimuse e-postiga kontot ei ole. Pakki saab anda, kui inimene on sisse loginud." });
  await grantPack(db, owner.id, order.packId, "admin", order.id);
  return { ok: true, value: undefined, message: "Pakk antud." };
}

/** Counts per status (for the filter chips). */
export async function orderStatusCounts(db: Q): Promise<Record<OrderStatus, number>> {
  const rows = await db.select({ status: orders.status, n: sql<number>`count(*)::int` }).from(orders).groupBy(orders.status);
  const out = { pending: 0, paid: 0, failed: 0, cancelled: 0, refunded: 0 } as Record<OrderStatus, number>;
  for (const r of rows) out[r.status] = r.n;
  return out;
}
