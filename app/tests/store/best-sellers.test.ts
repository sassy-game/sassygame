import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { orders } from "@/db/schema";
import { bestSellers, rankBestSellers, salesSince } from "@/domain/best-sellers";
import { makePack, makeTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const DAY = 24 * 60 * 60 * 1000;
let ref = 0;
async function order(packId: string, over: Partial<typeof orders.$inferInsert> = {}) {
  ref += 1;
  await db.insert(orders).values({
    reference: `BS-${Date.now()}-${ref}`,
    email: "buyer@example.com",
    packId,
    priceCents: 490,
    amountCents: 490,
    provider: "mock",
    status: "paid",
    paidAt: new Date(),
    ...over,
  });
}

describe("ranking", () => {
  const packs = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

  test("before any sale: the store's own order (featured first), five at most", () => {
    expect(rankBestSellers(packs, new Map()).map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
    expect(rankBestSellers([...packs, { id: "e" }, { id: "f" }], new Map())).toHaveLength(5);
  });

  test("sold packs first, the most sold first, then the rest in the store's order", () => {
    const sales = new Map([
      ["c", 2],
      ["d", 5],
    ]);
    expect(rankBestSellers(packs, sales).map((p) => p.id)).toEqual(["d", "c", "a", "b"]);
  });
});

describe("sales of the last 30 days", () => {
  test("only paid orders over 0 within the 30 days count", async () => {
    const now = new Date();
    const hot = await makePack(db, { priceCents: 490 });
    const quiet = await makePack(db, { priceCents: 490 });
    await order(hot.id);
    await order(hot.id);
    await order(quiet.id);
    await order(quiet.id, { status: "pending", paidAt: null });
    await order(quiet.id, { status: "refunded" });
    await order(quiet.id, { amountCents: 0 });
    await order(quiet.id, { paidAt: new Date(now.getTime() - 40 * DAY) });

    const sales = await salesSince(db, new Date(now.getTime() - 30 * DAY));
    expect(sales.get(hot.id)).toBe(2);
    expect(sales.get(quiet.id)).toBe(1);

    const top = await bestSellers(db, [quiet, hot], now);
    expect(top.map((p) => p.id)).toEqual([hot.id, quiet.id]);
  });
});
