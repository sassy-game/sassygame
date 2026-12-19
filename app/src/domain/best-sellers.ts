import { and, count, gt, gte, eq } from "drizzle-orm";
import type { Q } from "@/db/client";
import { orders } from "@/db/schema";
import type { Pack } from "./packs";

// "Enim ostetud" in the store (19.12, the owner's note): the packs sold most in the last 30 days. Free packs are not
// sold, so only paid orders over 0 count. Until there are enough sales (before launch, none), the row is filled with
// the packs the owner marked as featured, then the others in the store's own order.

export const BEST_SELLER_DAYS = 30;
export const BEST_SELLER_COUNT = 5;

/** Paid sales per pack id since `since`. */
export async function salesSince(db: Q, since: Date): Promise<Map<string, number>> {
  const rows = await db
    .select({ packId: orders.packId, n: count() })
    .from(orders)
    .where(and(eq(orders.status, "paid"), gt(orders.amountCents, 0), gte(orders.paidAt, since)))
    .groupBy(orders.packId);
  return new Map(rows.map((r) => [r.packId, Number(r.n)]));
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
