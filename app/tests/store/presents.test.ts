import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { entitlements, giftCards, orders, packs, presents } from "@/db/schema";
import { grantOrderPack, listOrders, refundOrder, savePresentReceiver } from "@/domain/admin/orders";
import { usersDetails } from "@/domain/admin/users";
import { checkGiftCard, GIFT_ALPHABET, giftCardOfOrder } from "@/domain/gift-cards";
import { isBundleOrder, markPaid, markUnpaid, paidOrdersOf, placeOrder, placePresentOrder } from "@/domain/orders";
import { grantPack, type Pack } from "@/domain/packs";
import {
  givenPackIds,
  newPresentToken,
  normalizePresentToken,
  openPresent,
  packsOfPresent,
  parsePresentForm,
  presentByToken,
  presentOfOrder,
  presentState,
  shareOf,
  sweepUnpaidPresents,
  type PresentDetails,
} from "@/domain/presents";
import { makePack, makeTestDb, makeUser } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

type User = Awaited<ReturnType<typeof makeUser>>;
const DAY = 86_400_000;
const details: PresentDetails = { recipientEmail: "friend@example.com", senderName: "Mark", message: "Reedel?", sendAt: null };
const owns = async (user: User, pack: Pack) =>
  (await db.select().from(entitlements).where(and(eq(entitlements.userId, user.id), eq(entitlements.packId, pack.id)))).length === 1;
const pay = (o: { reference: string; amountCents: number }, now?: Date) => markPaid(db, o.reference, { amountCents: o.amountCents, currency: "EUR" }, now);
const open = (token: string, user: User, now?: Date) => openPresent(db, token, user, "et", now);

const three = async () => [
  await makePack(db, { priceCents: 700 }),
  await makePack(db, { priceCents: 600, world: "games", kind: "challenge" }),
  await makePack(db, { priceCents: 1000, world: "room", kind: "scenarios" }),
];

/** A present of these packs; paid unless told otherwise. */
async function buy(list: Pack[], { over = {}, priceCents, now = new Date(), paid = true }: { over?: Partial<PresentDetails>; priceCents?: number; now?: Date; paid?: boolean } = {}) {
  const buyer = await makeUser(db);
  const order = await placePresentOrder(db, {
    user: buyer,
    packs: list,
    priceCents: priceCents ?? list.reduce((s, p) => s + p.priceCents, 0),
    present: { ...details, ...over },
    provider: "mock",
    locale: "et",
    prefix: "SG-",
    now,
  });
  if (paid) await pay(order, now);
  return { buyer, order, present: (await presentOfOrder(db, order.id))! };
}

describe("the link's secret", () => {
  test("twenty characters that a chat never cuts off, found in small letters too", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const token = newPresentToken();
      expect(token).toHaveLength(20);
      for (const ch of token) expect(GIFT_ALPHABET).toContain(ch);
      expect(normalizePresentToken(token.toLowerCase())).toBe(token);
      seen.add(token);
    }
    expect(seen.size).toBe(200);
    for (const bad of ["", null, 12, "A".repeat(19), "A".repeat(21), "0".repeat(20), `${"A".repeat(19)}%`]) expect(normalizePresentToken(bad)).toBeNull();
  });
});

describe("the form", () => {
  const typed = { how: "mail", email: " Friend@Example.com ", sender: "Mark", message: "", sendOn: "" };

  test("by e-mail it needs an address", () => {
    expect(parsePresentForm(typed)).toEqual({ ok: true, present: { recipientEmail: "friend@example.com", senderName: "Mark", message: null, sendAt: null } });
    expect(parsePresentForm({ ...typed, email: "friend", sender: "" })).toEqual({ ok: false, fields: ["email", "sender"] });
  });

  test("passed on as a link it needs neither an address nor a day, and keeps neither", () => {
    expect(parsePresentForm({ ...typed, how: "link", email: "half@", sendOn: "2020-01-01" })).toEqual({ ok: true, present: { recipientEmail: null, senderName: "Mark", message: null, sendAt: null } });
    expect(parsePresentForm({ ...typed, how: "link", sender: "" })).toEqual({ ok: false, fields: ["sender"] });
  });
});

describe("buying", () => {
  test("the link works only once it is paid, and the buyer gets no pack", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { buyer, order, present } = await buy([pack], { paid: false });
    expect(order).toMatchObject({ kind: "present", status: "pending", packId: pack.id, priceCents: 990, amountCents: 990, giftCardCents: 0, discountCents: 0 });
    expect(await presentByToken(db, present.token)).toBeNull();
    expect(await open(present.token, await makeUser(db))).toEqual({ kind: "unknown" });

    expect((await pay(order)).kind).toBe("paid");
    expect(await owns(buyer, pack)).toBe(false);
    const working = await presentByToken(db, present.token.toLowerCase());
    expect(working && presentState(working)).toBe("ready");
    expect(await paidOrdersOf(db, buyer.id)).toMatchObject([{ kind: "present", bundle: false, giftTo: "friend@example.com", openedAt: null, packs: [{ slug: pack.slug }] }]);
  });

  test("the bundle is one order with its three packs at their own prices", async () => {
    const list = await three();
    const { buyer, order, present } = await buy(list, { priceCents: 1990 });
    expect(order).toMatchObject({ kind: "present", packId: null, amountCents: 1990 });
    expect(isBundleOrder(order)).toBe(true);
    expect((await packsOfPresent(db, present)).packs.map((p) => p.id)).toEqual(list.map((p) => p.id));
    expect(await paidOrdersOf(db, buyer.id)).toMatchObject([{ kind: "present", bundle: true, packs: list.map((p) => ({ slug: p.slug })) }]);
  });

  test("a payment that failed opens nothing; one that comes after the present was swept away still brings a link", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const failed = await buy([pack], { paid: false });
    await markUnpaid(db, failed.order.reference, "failed");
    expect(await presentByToken(db, failed.present.token)).toBeNull();

    const old = new Date(Date.now() - 15 * DAY);
    const late = await buy([pack], { paid: false, now: old });
    const kept = await buy([pack], { now: old });
    expect(await sweepUnpaidPresents(db)).toBe(1);
    expect(await presentOfOrder(db, late.order.id)).toBeNull();
    expect(await presentOfOrder(db, kept.order.id)).not.toBeNull();
    await pay(late.order);
    const again = (await presentOfOrder(db, late.order.id))!;
    expect(again).toMatchObject({ recipientEmail: null, message: null });
    expect(presentState((await presentByToken(db, again.token))!)).toBe("ready");
  });

  test("its year begins on the day it is paid, or on the day its letter goes out", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const now = new Date("2026-12-26T10:00:00Z");
    expect((await buy([pack], { now })).present.expiresAt.toISOString()).toBe("2027-12-26T21:59:59.999Z");
    expect((await buy([pack], { now, over: { sendAt: new Date("2027-02-14T06:00:00Z") } })).present.expiresAt.toISOString()).toBe("2028-02-14T21:59:59.999Z");
  });

  test("nothing free and nothing empty is given", async () => {
    await expect(buy([], { priceCents: 100 })).rejects.toThrow(RangeError);
    await expect(buy([await makePack(db)])).rejects.toThrow(RangeError);
  });
});

describe("opening", () => {
  test("whoever opens it first gets the pack, once", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { present, order } = await buy([pack]);
    const [friend, other] = [await makeUser(db), await makeUser(db)];
    expect(await open(present.token, friend)).toEqual({ kind: "done", card: null });
    expect(await owns(friend, pack)).toBe(true);
    expect(await givenPackIds(db, order.id, friend.id)).toEqual(new Set([pack.id]));
    expect(await open(present.token, friend)).toEqual({ kind: "mine" });
    expect(await open(present.token, other)).toEqual({ kind: "opened" });
    expect(await owns(other, pack)).toBe(false);
    expect(await giftCardOfOrder(db, order.id)).toBeNull();
  });

  test("two at the same moment: one gets it", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { present } = await buy([pack]);
    const people = [await makeUser(db), await makeUser(db)];
    const both = await Promise.all(people.map((u) => open(present.token, u)));
    expect(both.map((r) => r.kind).sort()).toEqual(["done", "opened"]);
    expect((await Promise.all(people.map((u) => owns(u, pack)))).filter(Boolean)).toHaveLength(1);
  });

  test("a game they already have turns into a gift card for the same sum that works at once", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { buyer, present, order } = await buy([pack]);
    const friend = await makeUser(db);
    await grantPack(db, friend.id, pack.id, "purchase");
    const r = await open(present.token, friend);
    expect(r).toMatchObject({ kind: "done", card: { amountCents: 990, balanceCents: 990, recipientEmail: friend.email, senderName: "Mark", orderId: order.id } });
    if (r.kind !== "done" || !r.card) throw new Error("no card");
    expect(await checkGiftCard(db, r.card.code, { userId: friend.id, packIds: [] })).toMatchObject({ ok: true });
    // asked again it makes no second card
    expect(await open(present.token, friend)).toEqual({ kind: "mine" });
    expect(await db.select().from(giftCards).where(eq(giftCards.orderId, order.id))).toHaveLength(1);
    // the buyer never sees the address of the one who opened it
    expect((await paidOrdersOf(db, buyer.id))[0].giftTo).toBe("friend@example.com");
  });

  test("of the bundle's three they get the new ones, and a card for the share of the others", async () => {
    const list = await three();
    const { present, order } = await buy(list, { priceCents: 1990 });
    const friend = await makeUser(db);
    await grantPack(db, friend.id, list[0].id, "purchase");
    const r = await open(present.token, friend);
    // 700 of the 2300 they cost separately, of the 1990 that was paid
    expect(r).toMatchObject({ kind: "done", card: { amountCents: 606 } });
    expect(await givenPackIds(db, order.id, friend.id)).toEqual(new Set([list[1].id, list[2].id]));
    for (const p of list) expect(await owns(friend, p)).toBe(true);
  });

  test("the shares never come to more than what was paid", () => {
    const list = [{ packId: "a", priceCents: 700 }, { packId: "b", priceCents: 600 }, { packId: "c", priceCents: 1000 }];
    expect(shareOf(1990, list, new Set())).toBe(0);
    expect(shareOf(1990, list, new Set(["a", "b", "c"]))).toBe(1990);
    expect(shareOf(1990, list, new Set(["a", "b"]))).toBe(1125);
    expect(shareOf(1990, list, new Set(["c"]))).toBe(865);
  });

  test("a pack taken off sale meanwhile is still theirs", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { present } = await buy([pack]);
    await db.update(packs).set({ status: "archived" }).where(eq(packs.id, pack.id));
    const friend = await makeUser(db);
    expect((await open(present.token, friend)).kind).toBe("done");
    expect((await packsOfPresent(db, present)).packs).toHaveLength(1);
  });

  test("after a year it no longer opens", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { present } = await buy([pack]);
    const friend = await makeUser(db);
    expect(await open(present.token, friend, new Date(Date.now() + 367 * DAY))).toEqual({ kind: "expired" });
    expect(await owns(friend, pack)).toBe(false);
  });
});

describe("the owner's side", () => {
  test("refunded before it is opened: the link stops", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { present, order } = await buy([pack]);
    expect(await refundOrder(db, order.id)).toMatchObject({ ok: true, message: "Märgitud tagastatuks, kingituse link enam ei tööta." });
    expect(await open(present.token, await makeUser(db))).toEqual({ kind: "voided" });
  });

  test("refunded after it: the receiver loses the pack, the buyer keeps their own", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { buyer, present, order } = await buy([pack]);
    await grantPack(db, buyer.id, pack.id, "purchase");
    const friend = await makeUser(db);
    await open(present.token, friend);
    expect(await refundOrder(db, order.id)).toMatchObject({ ok: true, message: "Märgitud tagastatuks, saajalt võeti ära kõik, mis ta kingitusest sai." });
    expect(await owns(friend, pack)).toBe(false);
    expect(await owns(buyer, pack)).toBe(true);
  });

  test("refunded after it became a card: the card stops, what the receiver had before stays", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { present, order } = await buy([pack]);
    const friend = await makeUser(db);
    await grantPack(db, friend.id, pack.id, "purchase");
    const r = await open(present.token, friend);
    if (r.kind !== "done" || !r.card) throw new Error("no card");
    await refundOrder(db, order.id);
    expect(await checkGiftCard(db, r.card.code, { userId: friend.id, packIds: [] })).toMatchObject({ ok: false });
    expect(await owns(friend, pack)).toBe(true);
  });

  test("refunding the receiver's own late purchase of the same pack leaves the present alone", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const friend = await makeUser(db);
    const own = await placeOrder(db, { user: friend, pack, provider: "mock", locale: "et", prefix: "SG-" });
    if (own.kind !== "pending") throw new Error(own.kind);
    const { present } = await buy([pack]);
    await open(present.token, friend);
    await pay(own.order);
    await refundOrder(db, own.order.id);
    expect(await owns(friend, pack)).toBe(true);
  });

  test("a receiver who paid for the same pack too keeps it when the present is refunded", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const friend = await makeUser(db);
    const own = await placeOrder(db, { user: friend, pack, provider: "mock", locale: "et", prefix: "SG-" });
    if (own.kind !== "pending") throw new Error(own.kind);
    const { present, order } = await buy([pack]);
    await open(present.token, friend);
    await pay(own.order);
    expect(await refundOrder(db, order.id)).toMatchObject({ ok: true, message: expect.stringContaining(own.order.reference) });
    expect(await owns(friend, pack)).toBe(true);
    // it is their own order's now: refunding that one as well takes it
    await refundOrder(db, own.order.id);
    expect(await owns(friend, pack)).toBe(false);
  });

  test("the buyer cannot be handed the pack; the list finds a present by its receiver and says who opened it", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { present, order } = await buy([pack], { over: { recipientEmail: "kingi.saaja@example.com" } });
    expect(await grantOrderPack(db, order.id)).toMatchObject({ ok: false });
    const friend = await makeUser(db, "avaja@example.com");
    await open(present.token, friend);
    for (const q of ["kingi.saaja", "avaja@"]) {
      const { rows } = await listOrders(db, { q });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ order: { id: order.id }, present: { id: present.id }, openedBy: { email: "avaja@example.com" }, bought: null });
    }
    expect((await usersDetails(db, [friend.id])).get(friend.id)?.owned).toMatchObject([{ packSlug: pack.slug, presentId: present.id }]);
  });

  test("a mistyped address can be put right until it is opened", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { present } = await buy([pack], { over: { recipientEmail: null } });
    expect(await savePresentReceiver(db, present.id, { recipientEmail: "nobody" })).toMatchObject({ ok: false });
    expect(await savePresentReceiver(db, present.id, { recipientEmail: " New@Example.com" })).toMatchObject({ ok: true });
    expect((await db.select().from(presents).where(eq(presents.id, present.id)))[0].recipientEmail).toBe("new@example.com");
    await open(present.token, await makeUser(db));
    expect(await savePresentReceiver(db, present.id, { recipientEmail: "late@example.com" })).toMatchObject({ ok: false });
  });

  test("the order is counted at what was paid, once", async () => {
    const pack = await makePack(db, { priceCents: 990 });
    const { order } = await buy([pack]);
    expect((await pay(order)).kind).toBe("already");
    expect((await db.select().from(orders).where(eq(orders.id, order.id)))[0]).toMatchObject({ status: "paid", amountCents: 990 });
  });
});
