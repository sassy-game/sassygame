import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { entitlements, giftCards, giftCardUses, orders } from "@/db/schema";
import { navCounts } from "@/domain/admin/dashboard";
import { grantOrderPack, refundOrder } from "@/domain/admin/orders";
import { salesSince } from "@/domain/best-sellers";
import {
  checkGiftCard,
  createGiftCard,
  GIFT_ALPHABET,
  giftCardOfOrder,
  giftExpiry,
  giftSendDays,
  newGiftCode,
  normalizeGiftCode,
  parseGiftForm,
  parseGiftSettings,
  sweepUnpaidCards,
  type GiftCard,
} from "@/domain/gift-cards";
import { GIFT_PROVIDER, isShortOrder, markPaid, markUnpaid, paidOrdersOf, placeBundleOrder, placeGiftCardOrder, placeOrder, quote } from "@/domain/orders";
import type { Pack } from "@/domain/packs";
import { makePack, makeTestDb, makeUser } from "../helpers/db";
import { makeCode } from "./fixtures";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

type User = Awaited<ReturnType<typeof makeUser>>;
const base = { provider: "mock", locale: "et" as const, prefix: "SG-" };
const gift = { amountCents: 2500, recipientEmail: "friend@example.com", senderName: "Mark", message: null, sendAt: null };
const card = (amountCents = 2500, now = new Date()) => createGiftCard(db, { ...gift, amountCents, locale: "et", orderId: null }, now);
const read = async (c: Pick<GiftCard, "id">) => (await db.select().from(giftCards).where(eq(giftCards.id, c.id)))[0];
const owns = async (user: User, pack: Pack) =>
  (await db.select().from(entitlements).where(and(eq(entitlements.userId, user.id), eq(entitlements.packId, pack.id)))).length === 1;
const pay = (o: { reference: string; amountCents: number }, now?: Date) => markPaid(db, o.reference, { amountCents: o.amountCents, currency: "EUR" }, now);

async function buyPack(user: User, pack: Pack, c: GiftCard, now = new Date()) {
  const r = await placeOrder(db, { ...base, user, pack, cardInput: c.code, now });
  if (r.kind !== "pending" && r.kind !== "granted") throw new Error(JSON.stringify(r));
  return r.order!;
}

describe("the code", () => {
  test("SG- and eight characters that cannot be mistaken for one another", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const code = newGiftCode();
      expect(code).toMatch(/^SG-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      for (const ch of code.slice(3).replace("-", "")) expect(GIFT_ALPHABET).toContain(ch);
      expect(normalizeGiftCode(code)).toBe(code);
      seen.add(code);
    }
    expect(seen.size).toBe(300);
    for (const odd of "01258BILOSZ") expect(GIFT_ALPHABET).not.toContain(odd);
  });

  test("is found however it is typed, and nothing else passes for one", () => {
    for (const typed of ["sg-7kq4-m9xp", "SG7KQ4M9XP", " sg 7kq4 m9xp ", "SG–7KQ4–M9XP"]) expect(normalizeGiftCode(typed)).toBe("SG-7KQ4-M9XP");
    for (const typed of ["", null, 12, "MARIA10", "SG-12345678", "SG-7KQ4-M9X", "SG-7KQ4-M9XPP", "SG-7KQ4-M9X%"]) expect(normalizeGiftCode(typed)).toBeNull();
  });

  test("works to the end of the same day a year later", () => {
    expect(giftExpiry(new Date("2026-12-26T10:00:00Z")).toISOString()).toBe("2027-12-26T21:59:59.999Z");
    expect(giftExpiry(new Date("2026-06-30T22:30:00Z")).toISOString()).toBe("2027-07-01T20:59:59.999Z");
  });
});

describe("paying with a card", () => {
  test("a card that covers the pack: paid at once with nothing for the provider, the rest stays on it", async () => {
    const [user, pack, c] = [await makeUser(db), await makePack(db, { priceCents: 590 }), await card()];
    const q = await quote(db, { priceCents: 590, packIds: [pack.id], userId: user.id }, { card: c.code });
    expect(q).toMatchObject({ ok: true, card: { code: c.code, leftCents: 1910 }, giftCardCents: 590, toPayCents: 0 });
    const r = await placeOrder(db, { ...base, user, pack, cardInput: c.code.toLowerCase(), immediateAccess: true });
    expect(r).toMatchObject({ kind: "granted", order: { status: "paid", provider: GIFT_PROVIDER, priceCents: 590, giftCardCents: 590, amountCents: 0 } });
    expect(await owns(user, pack)).toBe(true);
    expect((await read(c)).balanceCents).toBe(1910);
    expect((await salesSince(db, new Date(Date.now() - 60_000))).get(pack.id)).toBe(1);
    expect((await paidOrdersOf(db, user.id))[0]).toMatchObject({ kind: "packs", bundle: false, giftCardCents: 590, amountCents: 0 });
  });

  test("a card that covers a part: the provider takes the rest, the card gives its part only when that is paid", async () => {
    const [user, pack, c] = [await makeUser(db), await makePack(db, { priceCents: 1490 }), await card(1000)];
    const order = await buyPack(user, pack, c);
    expect(order).toMatchObject({ status: "pending", provider: "mock", giftCardCents: 1000, amountCents: 490 });
    expect((await read(c)).balanceCents).toBe(1000);
    expect((await pay(order)).kind).toBe("paid");
    expect((await pay(order)).kind).toBe("already");
    expect((await read(c)).balanceCents).toBe(0);
    expect(await db.select().from(giftCardUses).where(eq(giftCardUses.orderId, order.id))).toMatchObject([{ amountCents: 1000, returnedAt: null }]);
    expect(await checkGiftCard(db, c.code, { userId: user.id, packIds: [] })).toEqual({ ok: false, problem: "giftEmpty" });
  });

  test("a discount code first, the card for what is left; a card is left alone when the code covers everything", async () => {
    const [user, pack, c] = [await makeUser(db), await makePack(db, { priceCents: 1000 }), await card(500)];
    const [ten, all] = [await makeCode(db, { percentOff: 10 }), await makeCode(db, { percentOff: 100 })];
    const item = { priceCents: 1000, packIds: [pack.id], userId: user.id };
    expect(await quote(db, item, { code: ten.code, card: c.code })).toMatchObject({ discountCents: 100, totalCents: 900, giftCardCents: 500, toPayCents: 400 });
    expect(await quote(db, item, { code: all.code, card: c.code })).toMatchObject({ card: null, giftCardCents: 0, toPayCents: 0 });
    const r = await placeOrder(db, { ...base, user, pack, codeInput: ten.code, cardInput: c.code });
    expect(r).toMatchObject({ kind: "pending", order: { discountCents: 100, giftCardCents: 500, amountCents: 400 } });
  });

  test("two checkouts cannot both spend the same money", async () => {
    const [a, b] = [await makeUser(db), await makeUser(db)];
    const [one, two] = [await makePack(db, { priceCents: 1490 }), await makePack(db, { priceCents: 1490 })];
    const c = await card(1000);
    const first = await buyPack(a, one, c);
    for (const user of [a, b]) expect(await placeOrder(db, { ...base, user, pack: two, cardInput: c.code })).toEqual({ kind: "code", problem: "giftHeld" });
    // the same person starting the same purchase again is not held up by their own first try
    expect((await buyPack(a, one, c)).giftCardCents).toBe(1000);
    // cancelled, or half an hour later, the money is free again
    await markUnpaid(db, first.reference, "cancelled");
    expect(await placeOrder(db, { ...base, user: b, pack: two, cardInput: c.code })).toEqual({ kind: "code", problem: "giftHeld" });
    expect((await buyPack(b, two, c, new Date(Date.now() + 31 * 60_000))).giftCardCents).toBe(1000);
  });

  test("what is not held can be spent meanwhile", async () => {
    const [user, dear, cheap, c] = [await makeUser(db), await makePack(db, { priceCents: 3000 }), await makePack(db, { priceCents: 590 }), await card(2500)];
    const ten = await makeCode(db, { amountOffCents: 2990, percentOff: null });
    // 10 cents to pay and 0 left for the provider: paid at once; then a pending order that holds 20 €
    expect(await placeOrder(db, { ...base, user: await makeUser(db), pack: dear, codeInput: ten.code, cardInput: c.code })).toMatchObject({ kind: "granted", order: { giftCardCents: 10 } });
    expect((await buyPack(user, dear, c)).giftCardCents).toBe(2490);
    expect(await placeOrder(db, { ...base, user, pack: cheap, cardInput: c.code })).toEqual({ kind: "code", problem: "giftHeld" });
  });

  test("a payment that comes after its hold ran out counts while the card still covers its part", async () => {
    const [user, pack, c] = [await makeUser(db), await makePack(db, { priceCents: 1490 }), await card(1000)];
    const late = await buyPack(user, pack, c);
    expect((await pay(late, new Date(Date.now() + 3 * 3_600_000))).kind).toBe("paid");
    expect(await owns(user, pack)).toBe(true);
    expect((await read(c)).balanceCents).toBe(0);
  });

  test("one card cannot pay for several old checkouts: the ones it no longer covers open nothing and wait for the owner", async () => {
    const [user, other] = [await makeUser(db), await makeUser(db)];
    const [a, b, d] = [await makePack(db, { priceCents: 1010 }), await makePack(db, { priceCents: 1010 }), await makePack(db, { priceCents: 700 })];
    const c = await card(1000);
    // each checkout is started once the one before it no longer holds the card's money
    const at = (n: number) => new Date(Date.now() + n * 40 * 60_000);
    const [first, second] = [await buyPack(user, a, c, at(0)), await buyPack(user, b, c, at(1))];
    await buyPack(other, d, c, at(2));
    expect((await read(c)).balanceCents).toBe(300);

    for (const [order, pack] of [[first, a], [second, b]] as const) {
      const r = await pay(order, at(2));
      expect(r.kind).toBe("short");
      expect(isShortOrder((r as { order: typeof first }).order)).toBe(true);
      expect(await owns(user, pack)).toBe(false);
      // the provider tells it again: still nothing
      expect((await pay(order, at(2))).kind).toBe("already");
      expect(await owns(user, pack)).toBe(false);
    }
    expect((await read(c)).balanceCents).toBe(300);

    // the owner sees both, until the money is given back or the pack given by hand
    const waiting = async () => (await navCounts(db, new Date(0))).stuckOrders;
    const before = await waiting();
    expect(await refundOrder(db, first.id)).toMatchObject({ ok: true, message: "Märgitud tagastatuks." });
    expect(await grantOrderPack(db, second.id)).toMatchObject({ ok: true });
    expect(before - (await waiting())).toBe(2);
    expect(await owns(user, b)).toBe(true);
    expect((await read(c)).balanceCents).toBe(300);
  });

  test("a card stopped while a payment was on its way pays nothing; the same pack bought again stays when the first money goes back", async () => {
    const [user, pack, c] = [await makeUser(db), await makePack(db, { priceCents: 1490 }), await card(1000)];
    const order = await buyPack(user, pack, c);
    await db.update(giftCards).set({ voidedAt: new Date() }).where(eq(giftCards.id, c.id));
    expect((await pay(order)).kind).toBe("short");
    const again = await placeOrder(db, { ...base, user, pack });
    if (again.kind !== "pending") throw new Error(again.kind);
    await pay(again.order);
    await refundOrder(db, order.id);
    expect(await owns(user, pack)).toBe(true);
  });

  test("a card that is unknown, stopped, too old or not paid for does not work", async () => {
    const [user, pack] = [await makeUser(db), await makePack(db, { priceCents: 590 })];
    const problem = async (code: string, now?: Date) => {
      const r = await placeOrder(db, { ...base, user, pack, cardInput: code, now });
      return r.kind === "code" ? r.problem : r.kind;
    };
    expect(await problem("SG-7777-7777")).toBe("giftUnknown");
    expect(await problem("nonsense")).toBe("giftUnknown");
    const c = await card();
    expect(await problem(c.code, new Date(c.expiresAt.getTime() + 1))).toBe("giftExpired");
    await db.update(giftCards).set({ voidedAt: new Date() }).where(eq(giftCards.id, c.id));
    expect(await problem(c.code)).toBe("giftVoided");
    const waiting = await placeGiftCardOrder(db, { ...base, user, gift });
    expect(await problem((await giftCardOfOrder(db, waiting.id))!.code)).toBe("giftUnknown");
    expect(await db.select().from(orders).where(and(eq(orders.userId, user.id), eq(orders.kind, "packs")))).toHaveLength(0);
  });

  test("the bundle: a card covers it wholly or in part; different three hold each other's money, the same three do not", async () => {
    const user = await makeUser(db);
    const three = async () => [
      await makePack(db, { priceCents: 900 }),
      await makePack(db, { world: "games", kind: "challenge", priceCents: 900 }),
      await makePack(db, { world: "room", kind: "scenarios", priceCents: 990 }),
    ];
    const [first, second] = [await three(), await three()];
    const small = await card(1000);
    const bundle = { ...base, user, bundlePriceCents: 1990 };
    const r = await placeBundleOrder(db, { ...bundle, packs: first, cardInput: small.code });
    expect(r).toMatchObject({ kind: "pending", order: { giftCardCents: 1000, amountCents: 990 } });
    expect(await placeBundleOrder(db, { ...bundle, packs: second, cardInput: small.code })).toEqual({ kind: "code", problem: "giftHeld" });
    expect(await placeBundleOrder(db, { ...bundle, packs: [...first].reverse(), cardInput: small.code })).toMatchObject({ kind: "pending" });
    const large = await card(5000);
    expect(await placeBundleOrder(db, { ...bundle, packs: second, cardInput: large.code })).toMatchObject({ kind: "granted", order: { status: "paid", amountCents: 0, giftCardCents: 1990 } });
    for (const p of second) expect(await owns(user, p)).toBe(true);
    expect((await read(large)).balanceCents).toBe(3010);
  });
});

describe("buying a card", () => {
  test("it works from the moment its order is paid, for a year", async () => {
    const user = await makeUser(db);
    const order = await placeGiftCardOrder(db, { ...base, user, gift });
    expect(order).toMatchObject({ kind: "gift_card", status: "pending", packId: null, amountCents: 2500 });
    const now = new Date("2027-01-10T12:00:00Z");
    expect((await pay(order, now)).kind).toBe("paid");
    const c = (await giftCardOfOrder(db, order.id))!;
    expect(c).toMatchObject({ balanceCents: 2500, recipientEmail: "friend@example.com", senderName: "Mark", activatedAt: now, expiresAt: giftExpiry(now) });
    expect(await db.select().from(entitlements).where(eq(entitlements.userId, user.id))).toHaveLength(0);
    expect((await paidOrdersOf(db, user.id))[0]).toMatchObject({ kind: "gift_card", bundle: false, giftTo: "friend@example.com", packs: [] });
  });

  test("one that waits for its day has its year from that day", async () => {
    const sendAt = new Date("2027-02-13T22:00:00Z");
    const order = await placeGiftCardOrder(db, { ...base, user: await makeUser(db), gift: { ...gift, sendAt } });
    await pay(order, new Date("2027-01-10T12:00:00Z"));
    expect((await giftCardOfOrder(db, order.id))!.expiresAt).toEqual(giftExpiry(sendAt));
  });

  test("cards nobody paid for go after two weeks, with the address typed for them; the others stay", async () => {
    const old = new Date(Date.now() - 15 * 86_400_000);
    const unpaid = await placeGiftCardOrder(db, { ...base, user: await makeUser(db), gift, now: old });
    const fresh = await placeGiftCardOrder(db, { ...base, user: await makeUser(db), gift });
    const paid = await placeGiftCardOrder(db, { ...base, user: await makeUser(db), gift, now: old });
    await pay(paid, old);
    expect(await sweepUnpaidCards(db)).toBe(1);
    expect(await giftCardOfOrder(db, unpaid.id)).toBeNull();
    for (const o of [fresh, paid]) expect(await giftCardOfOrder(db, o.id)).not.toBeNull();
    // money that comes after all still brings a card: to the buyer, whose friend's address is gone
    await pay(unpaid);
    expect(await giftCardOfOrder(db, unpaid.id)).toMatchObject({ balanceCents: 2500, recipientEmail: unpaid.email, activatedAt: expect.any(Date) });
  });
});

describe("refunds", () => {
  test("an order paid with a card: its part goes back on the card, once", async () => {
    const [user, pack, c] = [await makeUser(db), await makePack(db, { priceCents: 1490 }), await card(1000)];
    const order = await buyPack(user, pack, c);
    await pay(order);
    const r = await refundOrder(db, order.id);
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.message?.replace(/\s/g, " ")).toBe("Märgitud tagastatuks, pakk võeti ära. Kinkekaardile läks tagasi 10,00 €.");
    expect(await owns(user, pack)).toBe(false);
    expect((await read(c)).balanceCents).toBe(1000);
    expect((await refundOrder(db, order.id)).ok).toBe(false);
    expect((await read(c)).balanceCents).toBe(1000);
  });

  test("the order that bought a card: the card stops, and the owner reads how much of it was spent", async () => {
    const order = await placeGiftCardOrder(db, { ...base, user: await makeUser(db), gift });
    await pay(order);
    const c = (await giftCardOfOrder(db, order.id))!;
    await buyPack(await makeUser(db), await makePack(db, { priceCents: 590 }), c);
    const r = await refundOrder(db, order.id);
    expect(r.ok && r.message?.replace(/\s/g, " ")).toBe("Märgitud tagastatuks. Kinkekaart enam ei kehti. Sellest oli juba kasutatud 5,90 €.");
    expect((await read(c)).voidedAt).not.toBeNull();
  });
});

describe("the buying form", () => {
  const now = new Date("2026-12-26T10:00:00Z");
  const amounts = [1000, 2500, 5000];
  const typed = { amount: "2500", email: " Friend@Example.com ", sender: " Mark ", message: "Reedel\r\non lapsed ära.", sendOn: "" };

  test("reads what was typed", () => {
    expect(parseGiftForm(typed, amounts, now)).toEqual({
      ok: true,
      gift: { amountCents: 2500, recipientEmail: "friend@example.com", senderName: "Mark", message: "Reedel\non lapsed ära.", sendAt: null },
    });
    const later = parseGiftForm({ ...typed, message: " ", sendOn: "2027-02-14" }, amounts, now);
    expect(later).toMatchObject({ ok: true, gift: { message: null, sendAt: new Date("2027-02-13T22:00:00Z") } });
    // the day itself is "at once"
    expect(parseGiftForm({ ...typed, sendOn: "2026-12-26" }, amounts, now)).toMatchObject({ ok: true, gift: { sendAt: null } });
  });

  test("names every wrong field", () => {
    expect(parseGiftForm({}, amounts, now)).toEqual({ ok: false, fields: ["amount", "email", "sender"] });
    const wrong = { amount: "2400", email: "friend@", sender: "x".repeat(61), message: "x".repeat(301), sendOn: "2026-12-25" };
    expect(parseGiftForm(wrong, amounts, now)).toEqual({ ok: false, fields: ["amount", "email", "sender", "message", "sendOn"] });
    for (const sendOn of ["2027-02-30", "tomorrow", "2027-12-26"]) expect(parseGiftForm({ ...typed, sendOn }, amounts, now)).toEqual({ ok: false, fields: ["sendOn"] });
  });

  test("days from tomorrow to half a year ahead", () => {
    expect(giftSendDays(now)).toEqual({ min: "2026-12-27", max: "2027-06-24" });
  });

  test("broken settings fall back to 10, 25 and 50 €", () => {
    expect(parseGiftSettings(null)).toEqual({ enabled: true, amounts });
    expect(parseGiftSettings({ enabled: false, amounts: [] })).toEqual({ enabled: false, amounts });
    expect(parseGiftSettings({ amounts: [1500] })).toEqual({ enabled: true, amounts: [1500] });
  });
});
