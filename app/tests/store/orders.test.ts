import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { entitlements, orders } from "@/db/schema";
import { FREE_PROVIDER, isReference, markPaid, markUnpaid, paidOrdersOf, placeOrder, referenceNumber, type PlaceInput } from "@/domain/orders";
import { makePack, makeTestDb, makeUser } from "../helpers/db";
import { makeCode } from "./fixtures";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const entitlementsOf = (userId: string, packId: string) =>
  db.select().from(entitlements).where(and(eq(entitlements.userId, userId), eq(entitlements.packId, packId)));

async function pending(over: Partial<PlaceInput> = {}) {
  const user = await makeUser(db);
  const pack = await makePack(db, { priceCents: 690 });
  const result = await placeOrder(db, { user, pack, provider: "mock", locale: "en", prefix: "SG-", ...over });
  if (result.kind !== "pending") throw new Error(`expected a pending order, got ${result.kind}`);
  return { user, pack, order: result.order };
}

describe("references", () => {
  test("prefix + 8 digits", () => {
    for (let i = 0; i < 50; i++) expect(referenceNumber()).toMatch(/^[1-9]\d{7}$/);
    expect(isReference("SG-12345678", "SG-")).toBe(true);
    expect(isReference("MS-12345678", "SG-")).toBe(false);
    expect(isReference("SG-12ab", "SG-")).toBe(false);
  });
});

describe("placing an order", () => {
  test("a paid pack: a pending order at the pack's price, the code's discount stored on it", async () => {
    const code = await makeCode(db, { percentOff: 10 });
    const { order } = await pending({ codeInput: code.code.toLowerCase() });
    expect(order).toMatchObject({ status: "pending", priceCents: 690, discountCents: 69, amountCents: 621, discountCodeId: code.id, discountCode: code.code, provider: "mock", locale: "en" });
    expect(isReference(order.reference, "SG-")).toBe(true);
    expect(order.paidAt).toBeNull();
  });

  test("a code that does not work creates nothing", async () => {
    const user = await makeUser(db);
    const pack = await makePack(db, { priceCents: 690 });
    expect(await placeOrder(db, { user, pack, codeInput: "NOSUCHCODE", provider: "mock", locale: "et", prefix: "SG-" })).toEqual({ kind: "code", problem: "unknown" });
    expect(await db.select().from(orders).where(eq(orders.userId, user.id))).toHaveLength(0);
  });

  test("a free pack is granted at once, with no order", async () => {
    const user = await makeUser(db);
    const pack = await makePack(db, { priceCents: 0 });
    expect(await placeOrder(db, { user, pack, provider: "mock", locale: "et", prefix: "SG-" })).toEqual({ kind: "granted", order: null });
    expect(await entitlementsOf(user.id, pack.id)).toMatchObject([{ source: "free", orderId: null }]);
  });

  test("a 100 % discount is a paid order of 0 and grants the pack in the same step", async () => {
    const code = await makeCode(db, { percentOff: 100 });
    const user = await makeUser(db);
    const pack = await makePack(db, { priceCents: 990 });
    const result = await placeOrder(db, { user, pack, codeInput: code.code, provider: "mock", locale: "et", prefix: "SG-" });
    expect(result.kind).toBe("granted");
    const order = result.kind === "granted" ? result.order! : null!;
    expect(order).toMatchObject({ status: "paid", amountCents: 0, discountCents: 990, provider: FREE_PROVIDER });
    expect(order.paidAt).not.toBeNull();
    expect(await entitlementsOf(user.id, pack.id)).toMatchObject([{ source: "purchase", orderId: order.id }]);
  });

  test("the last use of a code cannot be taken twice by free orders", async () => {
    const code = await makeCode(db, { amountOffCents: 5000, percentOff: null, maxUses: 1 });
    const pack = await makePack(db, { priceCents: 500 });
    const [a, b] = await Promise.all([makeUser(db), makeUser(db)]);
    const results = await Promise.all([a, b].map((user) => placeOrder(db, { user, pack, codeInput: code.code, provider: "mock", locale: "et", prefix: "SG-" })));
    expect(results.map((r) => r.kind).sort()).toEqual(["code", "granted"]);
  });

  test("a pending checkout holds a limited code's last use, but not against the same person", async () => {
    const code = await makeCode(db, { percentOff: 10, maxUses: 1 });
    const pack = await makePack(db, { priceCents: 690 });
    const [a, b] = await Promise.all([makeUser(db), makeUser(db)]);
    const at = new Date("2026-11-29T10:00:00Z");
    const place = (user: { id: string; email: string }, now: Date) =>
      placeOrder(db, { user, pack, codeInput: code.code, provider: "mock", locale: "et", prefix: "SG-", now });

    expect((await place(a, at)).kind).toBe("pending");
    expect(await place(b, new Date("2026-11-29T10:10:00Z"))).toEqual({ kind: "code", problem: "held" });
    expect((await place(a, new Date("2026-11-29T10:10:00Z"))).kind).toBe("pending");
    // After the hold, an unpaid checkout no longer blocks anyone.
    expect((await place(b, new Date("2026-11-29T10:45:00Z"))).kind).toBe("pending");
  });

  test("retrying the same pack holds one use, however often", async () => {
    const code = await makeCode(db, { percentOff: 10, maxUses: 2 });
    const pack = await makePack(db, { priceCents: 690 });
    const [a, b, c] = await Promise.all([makeUser(db), makeUser(db), makeUser(db)]);
    const place = (user: { id: string; email: string }) => placeOrder(db, { user, pack, codeInput: code.code, provider: "mock", locale: "et", prefix: "SG-" });
    for (let i = 0; i < 3; i++) expect((await place(a)).kind).toBe("pending");
    expect((await place(b)).kind).toBe("pending");
    expect(await place(c)).toEqual({ kind: "code", problem: "held" });
  });

  test("one person's pending checkouts for different packs each hold a use", async () => {
    const code = await makeCode(db, { percentOff: 10, maxUses: 2 });
    const [p1, p2, p3] = await Promise.all([1, 2, 3].map(() => makePack(db, { priceCents: 690 })));
    const [a, b] = await Promise.all([makeUser(db), makeUser(db)]);
    const place = (user: { id: string; email: string }, pack: { id: string; priceCents: number }) =>
      placeOrder(db, { user, pack, codeInput: code.code, provider: "mock", locale: "et", prefix: "SG-" });
    expect((await place(a, p1)).kind).toBe("pending");
    expect((await place(a, p2)).kind).toBe("pending");
    expect(await place(a, p3)).toEqual({ kind: "code", problem: "held" });
    expect(await place(b, p1)).toEqual({ kind: "code", problem: "held" });
    // A retry of a pack the person is already paying for is not refused.
    expect((await place(a, p1)).kind).toBe("pending");
  });

  test("a code used up by payments says so, not held", async () => {
    const code = await makeCode(db, { percentOff: 10, maxUses: 1 });
    const { order } = await pending({ codeInput: code.code });
    await markPaid(db, order.reference, { amountCents: order.amountCents, currency: "EUR" });
    const pack = await makePack(db, { priceCents: 690 });
    const user = await makeUser(db);
    expect(await placeOrder(db, { user, pack, codeInput: code.code, provider: "mock", locale: "et", prefix: "SG-" })).toEqual({ kind: "code", problem: "usedUp" });
  });

  test("checkouts placed at the same time cannot both hold a code's last use", async () => {
    const code = await makeCode(db, { percentOff: 10, maxUses: 1 });
    const pack = await makePack(db, { priceCents: 690 });
    const users = await Promise.all([makeUser(db), makeUser(db), makeUser(db)]);
    const results = await Promise.all(users.map((user) => placeOrder(db, { user, pack, codeInput: code.code, provider: "mock", locale: "et", prefix: "SG-" })));
    expect(results.map((r) => r.kind).sort()).toEqual(["code", "code", "pending"]);
  });

  test("an owned pack is not sold again", async () => {
    const { user, pack, order } = await pending();
    await markPaid(db, order.reference, { amountCents: order.amountCents, currency: "EUR" });
    expect(await placeOrder(db, { user, pack, provider: "mock", locale: "et", prefix: "SG-" })).toEqual({ kind: "owned" });
  });
});

describe("marking an order paid", () => {
  test("grants the pack once; a second notification changes nothing", async () => {
    const { user, pack, order } = await pending();
    const first = await markPaid(db, order.reference, { amountCents: 690, currency: "EUR" }, new Date("2026-11-29T10:00:00Z"));
    expect(first.kind).toBe("paid");
    expect(await entitlementsOf(user.id, pack.id)).toMatchObject([{ source: "purchase", orderId: order.id }]);

    const second = await markPaid(db, order.reference, { amountCents: 690, currency: "EUR" }, new Date("2026-11-29T11:00:00Z"));
    expect(second.kind).toBe("already");
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(row.status).toBe("paid");
    expect(row.paidAt).toEqual(new Date("2026-11-29T10:00:00Z"));
    expect(await entitlementsOf(user.id, pack.id)).toHaveLength(1);
    expect((await paidOrdersOf(db, user.id)).map((o) => o.reference)).toEqual([order.reference]);
  });

  test("concurrent notifications pay it exactly once", async () => {
    const { order } = await pending();
    const results = await Promise.all([1, 2, 3].map(() => markPaid(db, order.reference, { amountCents: 690, currency: "EUR" })));
    expect(results.filter((r) => r.kind === "paid")).toHaveLength(1);
    expect(results.filter((r) => r.kind === "already")).toHaveLength(2);
  });

  test("another amount or currency is refused and nothing changes", async () => {
    const { user, pack, order } = await pending();
    expect((await markPaid(db, order.reference, { amountCents: 1, currency: "EUR" })).kind).toBe("mismatch");
    expect((await markPaid(db, order.reference, { amountCents: null, currency: "EUR" })).kind).toBe("mismatch");
    expect((await markPaid(db, order.reference, { amountCents: 690, currency: "USD" })).kind).toBe("mismatch");
    const [row] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(row.status).toBe("pending");
    expect(await entitlementsOf(user.id, pack.id)).toHaveLength(0);
  });

  test("an unknown reference changes nothing", async () => {
    expect(await markPaid(db, "SG-00000001", { amountCents: 1, currency: "EUR" })).toEqual({ kind: "unknown" });
  });

  test("money that arrives after a cancel still counts; a refunded order is never paid again", async () => {
    const { order } = await pending();
    expect((await markUnpaid(db, order.reference, "cancelled"))?.status).toBe("cancelled");
    expect((await markPaid(db, order.reference, { amountCents: 690, currency: "EUR" })).kind).toBe("paid");
    // only a pending order is cancelled
    expect((await markUnpaid(db, order.reference, "cancelled"))?.status).toBe("paid");

    const other = await pending();
    await db.update(orders).set({ status: "refunded", paidAt: new Date() }).where(eq(orders.id, other.order.id));
    expect((await markPaid(db, other.order.reference, { amountCents: 690, currency: "EUR" })).kind).toBe("refused");
  });
});
