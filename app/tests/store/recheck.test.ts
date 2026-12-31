import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { entitlements, orders } from "@/db/schema";
import { ordersToLook, refundOrder } from "@/domain/admin/orders";
import { deleteUser } from "@/domain/admin/users";
import { markPaid, placeBundleOrder, placeOrder, setProviderOrderId } from "@/domain/orders";
import { grantPack } from "@/domain/packs";
import { mapMontonioStatus } from "@/server/payments/montonio";
import type { PaymentEvent, PaymentProvider, PaymentStatus } from "@/server/payments/provider";
import { recheckOrder, recheckWaiting } from "@/server/payments/recheck";
import { settle } from "@/server/payments/settle";
import { makePack, makeTestDb, makeUser } from "../helpers/db";

// Money that did not follow the usual way: taken back at the bank, a notice that never came, the same pack paid twice.

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const read = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];
const grants = (userId: string, packId: string) => db.select().from(entitlements).where(and(eq(entitlements.userId, userId), eq(entitlements.packId, packId)));

/** A provider that says what `says` holds for an order's reference; what it was asked is in `asked`. */
function provider(says: Record<string, Partial<PaymentEvent> & { status: PaymentStatus }> = {}) {
  const asked: string[] = [];
  const p = {
    name: "montonio",
    referencePrefix: "SG-",
    look: async (o: { reference: string; providerOrderId: string | null }) => {
      asked.push(o.reference);
      const a = says[o.reference];
      return a ? { reference: o.reference, amountCents: 690, currency: "EUR", providerOrderId: o.providerOrderId, ...a } : null;
    },
  } as unknown as PaymentProvider;
  return { p, asked, says };
}

async function waiting(age: number, opts: { sent?: boolean; user?: Awaited<ReturnType<typeof makeUser>>; pack?: Awaited<ReturnType<typeof makePack>> } = {}) {
  const user = opts.user ?? (await makeUser(db));
  const pack = opts.pack ?? (await makePack(db, { priceCents: 690 }));
  const r = await placeOrder(db, { user, pack, provider: "montonio", locale: "et", prefix: "SG-" });
  if (r.kind !== "pending") throw new Error(r.kind);
  if (opts.sent !== false) await setProviderOrderId(db, r.order.id, `mt-${r.order.reference}`);
  await db.update(orders).set({ createdAt: new Date(Date.now() - age) }).where(eq(orders.id, r.order.id));
  return { user, pack, order: await read(r.order.id) };
}

describe("money that went back", () => {
  test("Montonio's words for it", () => {
    expect(["VOIDED", "REFUNDED"].map(mapMontonioStatus)).toEqual(["reversed", "reversed"]);
    // only a part of it: the order stays paid
    expect(mapMontonioStatus("PARTIALLY_REFUNDED")).toBe("pending");
  });

  test("a paid order is marked refunded and its pack taken; told twice, nothing more happens", async () => {
    const { user, pack, order } = await waiting(0);
    const { p } = provider();
    const event = { reference: order.reference, amountCents: 690, currency: "EUR", providerOrderId: order.providerOrderId };
    expect(await settle(db, p, { ...event, status: "paid" })).toMatchObject({ outcome: "paid" });
    expect(await grants(user.id, pack.id)).toHaveLength(1);
    expect(await settle(db, p, { ...event, status: "reversed" })).toMatchObject({ outcome: "reversed", order: { status: "refunded" } });
    expect(await grants(user.id, pack.id)).toHaveLength(0);
    await settle(db, p, { ...event, status: "reversed" });
    expect((await read(order.id)).status).toBe("refunded");
  });

  test("before it was ever paid here: closed for good, a paid notice that comes late opens nothing", async () => {
    const { user, pack, order } = await waiting(0);
    const event = { reference: order.reference, amountCents: 690, currency: "EUR", providerOrderId: null };
    expect(await settle(db, provider().p, { ...event, status: "reversed" })).toMatchObject({ outcome: "failed", order: { status: "refunded" } });
    expect(await settle(db, provider().p, { ...event, status: "paid" })).toMatchObject({ outcome: "refused" });
    expect(await grants(user.id, pack.id)).toHaveLength(0);
  });

  test("the same for one that had failed or been cancelled here", async () => {
    const { user, pack, order } = await waiting(0);
    const event = { reference: order.reference, amountCents: 690, currency: "EUR", providerOrderId: null };
    await settle(db, provider().p, { ...event, status: "failed" });
    await settle(db, provider().p, { ...event, status: "reversed" });
    await settle(db, provider().p, { ...event, status: "paid" });
    expect((await read(order.id)).status).toBe("refunded");
    expect(await grants(user.id, pack.id)).toHaveLength(0);
  });
});

describe("orders left waiting", () => {
  test("the daily run asks about those over an hour old and settles what the provider says", async () => {
    const [paid, dead, fresh] = [await waiting(2 * HOUR), await waiting(2 * HOUR), await waiting(HOUR / 2)];
    const { p, asked, says } = provider();
    says[paid.order.reference] = { status: "paid" };
    says[dead.order.reference] = { status: "failed" };
    const told: string[] = [];
    expect(await recheckWaiting(db, p, (o) => void told.push(o.id))).toEqual({ asked: 2, settled: 2, closed: 0 });
    expect(asked.sort()).toEqual([paid.order.reference, dead.order.reference].sort());
    expect((await read(paid.order.id)).status).toBe("paid");
    expect(await grants(paid.user.id, paid.pack.id)).toHaveLength(1);
    // the buyer gets the letter they would have had
    expect(told).toEqual([paid.order.id]);
    expect((await read(dead.order.id)).status).toBe("failed");
    expect((await read(fresh.order.id)).status).toBe("pending");
  });

  test("one that never reached the provider closes after a day, one nobody paid after two weeks", async () => {
    const [never, neverYet, old, recent] = [await waiting(25 * HOUR, { sent: false }), await waiting(3 * HOUR, { sent: false }), await waiting(15 * DAY), await waiting(3 * DAY)];
    expect(await recheckWaiting(db, provider().p)).toEqual({ asked: 2, settled: 0, closed: 2 });
    const now = await Promise.all([never, neverYet, old, recent].map(async (x) => (await read(x.order.id)).status));
    expect(now).toEqual(["cancelled", "pending", "cancelled", "pending"]);
    // money that still comes counts
    expect(await markPaid(db, old.order.reference, { amountCents: 690, currency: "EUR" })).toMatchObject({ kind: "paid" });
  });

  test("paid with another amount: left for the owner to look at, however old", async () => {
    const { order } = await waiting(20 * DAY);
    const { p, says } = provider();
    says[order.reference] = { status: "paid", amountCents: 100 };
    expect(await recheckWaiting(db, p)).toMatchObject({ settled: 0, closed: 0 });
    expect((await read(order.id)).status).toBe("pending");
    expect(await recheckOrder(db, p, order)).toBe("mismatch");
  });

  test("another provider's order, or no provider at all, is not asked about", async () => {
    const { order } = await waiting(2 * HOUR);
    expect(await recheckOrder(db, null, order)).toBeNull();
    const { p, asked } = provider();
    expect(await recheckOrder(db, { ...p, name: "mock" } as PaymentProvider, order)).toBeNull();
    expect(asked).toEqual([]);
  });
});

describe("the same pack paid twice", () => {
  test("it is something to look at; refunding either one leaves the pack with the other", async () => {
    const first = await waiting(0);
    const second = await waiting(0, { user: first.user, pack: first.pack });
    for (const o of [first.order, second.order]) await markPaid(db, o.reference, { amountCents: 690, currency: "EUR" });
    expect((await ordersToLook(db)).twice).toEqual([expect.arrayContaining([first.order.reference, second.order.reference])]);

    const [held] = await grants(first.user.id, first.pack.id);
    const opened = held.orderId === first.order.id ? first.order : second.order;
    const other = opened === first.order ? second.order : first.order;
    // the one that opened the pack goes back: the pack now stands on the other
    const r = await refundOrder(db, opened.id);
    expect(r).toMatchObject({ ok: true, value: { removed: false }, message: expect.stringContaining(other.reference) });
    expect(await grants(first.user.id, first.pack.id)).toMatchObject([{ orderId: other.id }]);
    expect((await ordersToLook(db)).twice).toEqual([]);
    // and the last one takes it away
    expect(await refundOrder(db, other.id)).toMatchObject({ ok: true, value: { removed: true } });
    expect(await grants(first.user.id, first.pack.id)).toHaveLength(0);
  });

  test("a bundle with a pack also bought alone: that pack stays, the bundle's other two go", async () => {
    const user = await makeUser(db);
    const [a, b, c] = [
      await makePack(db, { priceCents: 690 }),
      await makePack(db, { world: "games", kind: "challenge", priceCents: 690 }),
      await makePack(db, { world: "room", kind: "scenarios", priceCents: 990 }),
    ];
    const alone = await waiting(0, { user, pack: a });
    const r = await placeBundleOrder(db, { user, packs: [a, b, c], bundlePriceCents: 1990, provider: "montonio", locale: "et", prefix: "SG-" });
    if (r.kind !== "pending") throw new Error(r.kind);
    await markPaid(db, alone.order.reference, { amountCents: 690, currency: "EUR" });
    await markPaid(db, r.order.reference, { amountCents: 1990, currency: "EUR" });
    expect((await ordersToLook(db)).twice).toHaveLength(1);
    await refundOrder(db, r.order.id);
    expect([await grants(user.id, a.id), await grants(user.id, b.id), await grants(user.id, c.id)].map((g) => g.length)).toEqual([1, 0, 0]);
  });

  test("two people, or a pack given by hand beside one purchase, is no double payment", async () => {
    const pack = await makePack(db, { priceCents: 690 });
    for (let i = 0; i < 2; i++) {
      const { user, order } = await waiting(0, { pack });
      if (i) await grantPack(db, user.id, pack.id, "admin");
      await markPaid(db, order.reference, { amountCents: 690, currency: "EUR" });
    }
    expect((await ordersToLook(db)).twice).toEqual([]);
  });
});

test("an account cannot be deleted in the middle of its payment", async () => {
  const { user, order } = await waiting(HOUR / 2);
  expect(await deleteUser(db, user.id, user.email)).toMatchObject({ ok: false, errors: { _: expect.stringContaining("makse") } });
  await db.update(orders).set({ createdAt: new Date(Date.now() - 2 * HOUR) }).where(eq(orders.id, order.id));
  expect(await deleteUser(db, user.id, user.email)).toMatchObject({ ok: true });
});
