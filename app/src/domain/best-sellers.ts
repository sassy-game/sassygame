import { and, count, gt, gte, eq, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { orderPacks, orders } from "@/db/schema";
import type { Pack } from "./packs";

// "Enim ostetud" in the store (19.12, the owner's note): the packs sold most in the last 30 days. Free packs are not
// sold, so only paid orders over 0 count, paid with money or with a gift card. Until there are enough sales (before
// launch, none), the row is filled with the packs the owner marked as featured, then the others in the store's own order.

export const BEST_SELLER_DAYS = 30;
export const BEST_SELLER_COUNT = 5;

/** Paid sales per pack id since `since`; each pack of a bundle counts as one sale of it. */
export async function salesSince(db: Q, since: Date): Promise<Map<string, number>> {
  const paid = and(eq(orders.status, "paid"), gt(sql`${orders.amountCents} + ${orders.giftCardCents}`, 0), gte(orders.paidAt, since));
  const [single, bundled] = await Promise.all([
    db.select({ packId: orders.packId, n: count() }).from(orders).where(paid).groupBy(orders.packId),
    db.select({ packId: orderPacks.packId, n: count() }).from(orderPacks).innerJoin(orders, eq(orderPacks.orderId, orders.id)).where(paid).groupBy(orderPacks.packId),
  ]);
  const out = new Map<string, number>();
  for (const r of [...single, ...bundled]) if (r.packId) out.set(r.packId, (out.get(r.packId) ?? 0) + Number(r.n));
  return out;
}

/**
 * The best sellers among `packs` (already in the store's order: featured first, then by position). Sold packs first, the
 * most sold first; then the rest in the store's order, so the row is never empty while there are packs.
 */
export function rankBestSellers<P extends Pick<Pack, "id">>(packs: P[], sales: Map<string, number>, limit = BEST_SELLER_COUNT): P[] {
  const sold = packs.filter((p) => (sales.get(p.id) ?? 0) > 0).sort((a, b) => (sales.get(b.id) ?? 0) - (sales.get(a.id) ?? 0));
  const rest = packs.filter((p) => !sales.get(p.id));
  return [...sold, ...rest].slice(0, limit);
}

/** The store's "Enim ostetud" row. */
export async function bestSellers(db: Q, packs: Pack[], now = new Date()): Promise<Pack[]> {
  const since = new Date(now.getTime() - BEST_SELLER_DAYS * 24 * 60 * 60 * 1000);
  return rankBestSellers(packs, await salesSince(db, since));
}
