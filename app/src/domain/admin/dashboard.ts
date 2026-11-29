import { and, desc, eq, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { orders, packs, users } from "@/db/schema";
import { tallinnMonth, tallinnMonthRange } from "./form";

// The overview: a few counts for this (Tallinn) month and the latest orders.

export async function dashboard(db: Q, now = new Date()) {
  const month = tallinnMonth(now);
  const { start, end } = tallinnMonthRange(month);
  const paidTime = sql`coalesce(${orders.paidAt}, ${orders.createdAt})`;
  const [[published], [people], [sales], latest] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(packs).where(eq(packs.status, "published")),
    db.select({ n: sql<number>`count(*)::int` }).from(users),
    db
      .select({ n: sql<number>`count(*)::int`, cents: sql<number>`coalesce(sum(${orders.amountCents}), 0)::int` })
      .from(orders)
      .where(
        and(
          eq(orders.status, "paid"),
          sql`${paidTime} >= ${start.toISOString()}::timestamptz`,
          sql`${paidTime} < ${end.toISOString()}::timestamptz`,
        ),
      ),
    db
      .select({ order: orders, packTitle: packs.title })
      .from(orders)
      .innerJoin(packs, eq(orders.packId, packs.id))
      .orderBy(desc(orders.createdAt))
      .limit(10),
  ]);
  return { month, publishedPacks: published.n, users: people.n, paidOrders: sales.n, revenueCents: sales.cents, latest };
}
