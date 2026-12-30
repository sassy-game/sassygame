import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { mailLog, orders, users, withdrawals } from "@/db/schema";
import { refundOrder } from "@/domain/admin/orders";
import { listWithdrawals } from "@/domain/admin/withdrawals";
import { giftCardOfOrder } from "@/domain/gift-cards";
import { markPaid, placeGiftCardOrder, placeOrder, placePresentOrder } from "@/domain/orders";
import { openPresent, presentOfOrder } from "@/domain/presents";
import {
  isBuyers,
  parseStatement,
  purchasesOf,
  recordWithdrawal,
  referencesIn,
  refundBy,
  rightOf,
  rightsOf,
  withdrawUntil,
  WITHDRAW_CONTRACT_MAX,
  WITHDRAW_NAME_MAX,
} from "@/domain/withdrawals";
import { makePack, makeTestDb, makeUser } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const DAY = 86_400_000;
const at = (iso: string) => new Date(iso);
const pay = (o: { reference: string; amountCents: number }, now?: Date) => markPaid(db, o.reference, { amountCents: o.amountCents, currency: "EUR" }, now);
const letterWent = (orderId: string, sentAt: Date, status: "sent" | "failed" = "sent") =>
  db.insert(mailLog).values({ key: `order:${orderId}`, kind: "order", status, sentAt: status === "sent" ? sentAt : null });

async function buyPack({ now = new Date(), immediateAccess = true, letter = true } = {}) {
  const user = await makeUser(db);
  const pack = await makePack(db, { priceCents: 690 });
  const r = await placeOrder(db, { user, pack, provider: "mock", locale: "et", prefix: "SG-", immediateAccess, now });
  if (r.kind !== "pending") throw new Error(r.kind);
  await pay(r.order, now);
  if (letter) await letterWent(r.order.id, now);
  return { user, order: r.order };
}

async function buyCard({ now = new Date(), user }: { now?: Date; user?: { id: string; email: string } } = {}) {
  const buyer = user ?? (await makeUser(db));
  const order = await placeGiftCardOrder(db, {
    user: buyer,
    gift: { amountCents: 2500, recipientEmail: "friend@example.com", senderName: "Mark", message: null, sendAt: null },
    provider: "mock",
    locale: "et",
    prefix: "SG-",
    now,
  });
  await pay(order, now);
  return { user: buyer, order };
}

const statement = (over: Partial<{ name: string; contract: string; email: string }> = {}) => ({ name: "Mari Näide", contract: "SG-12345678", email: "mari@example.com", ...over });
const send = (s: ReturnType<typeof statement>, now?: Date) => recordWithdrawal(db, s, { locale: "et", prefix: "SG-" }, now);

describe("the fourteen days", () => {
  test("bought on 29 December: until the last moment of 12 January, in Estonian time", () => {
    expect(withdrawUntil(at("2026-12-29T10:00:00Z")).toISOString()).toBe("2027-01-12T21:59:59.999Z");
  });

  test("the day is the Estonian one: 23:30 UTC is already the next day here", () => {
    expect(withdrawUntil(at("2026-12-29T23:30:00Z")).toISOString()).toBe("2027-01-13T21:59:59.999Z");
  });

  test("a change to summer time in between moves nothing", () => {
    // 28 March 2027 is 23 hours long
    expect(withdrawUntil(at("2027-03-20T10:00:00Z")).toISOString()).toBe("2027-04-03T20:59:59.999Z");
  });

  test("the money is due fourteen days after the statement came", () => {
    expect(refundBy(at("2026-12-30T12:32:00Z")).toISOString()).toBe("2027-01-13T21:59:59.999Z");
  });
});

describe("who still has the right", () => {
  const bought = at("2026-12-20T10:00:00Z");
  const order = { kind: "packs" as const, status: "paid" as const, immediateAccessAt: bought, paidAt: bought };
  const letter = at("2026-12-20T10:01:00Z");
  const soon = at("2026-12-22T10:00:00Z");

  test("a pack opened at once: none, once the purchase letter has gone out", () => {
    expect(rightOf(order, letter, soon)).toEqual({ kind: "opened" });
  });

  test("the same pack keeps the right until its letter goes out: the law wants the confirmation too", () => {
    expect(rightOf(order, null, soon).kind).toBe("yes");
    expect(rightOf(order, at("2026-12-23T06:00:00Z"), soon).kind).toBe("yes");
  });

  test("a pack without the tick, a gift card and a present: fourteen days", () => {
    for (const o of [{ ...order, immediateAccessAt: null }, { ...order, kind: "gift_card" as const }, { ...order, kind: "present" as const }]) {
      expect(rightOf(o, letter, soon)).toEqual({ kind: "yes", until: withdrawUntil(bought) });
    }
  });

  test("the last moment still counts, the next does not", () => {
    const card = { ...order, kind: "gift_card" as const };
    const until = withdrawUntil(bought);
    expect(rightOf(card, letter, until).kind).toBe("yes");
    expect(rightOf(card, letter, new Date(until.getTime() + 1))).toEqual({ kind: "late", until });
  });

  test("never paid, or paid back already", () => {
    expect(rightOf({ ...order, status: "pending", paidAt: null }, null, soon)).toEqual({ kind: "unpaid" });
    expect(rightOf({ ...order, status: "refunded" }, letter, soon)).toEqual({ kind: "refunded" });
  });

  test("from the database: a letter that failed does not end the right", async () => {
    const sent = await buyPack();
    const failed = await buyPack({ letter: false });
    await letterWent(failed.order.id, new Date(), "failed");
    const rights = await rightsOf(db, [sent.order.id, failed.order.id]);
    expect(rights.get(sent.order.id)?.kind).toBe("opened");
    expect(rights.get(failed.order.id)?.kind).toBe("yes");
    expect((await rightsOf(db, [])).size).toBe(0);
  });

  test("a buyer's own purchases, with the right of each; one that cost nothing is not among them", async () => {
    const { user, order: pack } = await buyPack({ now: new Date(Date.now() - DAY) });
    const { order: card } = await buyCard({ user });
    await db.insert(orders).values({ reference: `SG-${Date.now()}`, userId: user.id, email: user.email, priceCents: 690, discountCents: 690, amountCents: 0, provider: "free", status: "paid", paidAt: new Date() });
    const list = await purchasesOf(db, user.id);
    expect(list.map((o) => [o.reference, o.right.kind])).toEqual([
      [card.reference, "yes"],
      [pack.reference, "opened"],
    ]);
  });
});

describe("the form", () => {
  const typed = { name: " Mari  Näide ", contract: "SG-12345678", email: " Mari@Example.com " };

  test("what was typed, tidied", () => {
    expect(parseStatement(typed)).toEqual({ ok: true, statement: { name: "Mari Näide", contract: "SG-12345678", email: "mari@example.com" } });
  });

  test("a chosen purchase stands for the number; 'other' leaves the typed words", () => {
    expect(parseStatement({ ...typed, contract: "", pick: "SG-87654321" })).toMatchObject({ ok: true, statement: { contract: "SG-87654321" } });
    expect(parseStatement({ ...typed, contract: "kinkekaart\nenne jõule", pick: "other" })).toMatchObject({ ok: true, statement: { contract: "kinkekaart enne jõule" } });
    expect(parseStatement({ ...typed, contract: "", pick: "other" })).toEqual({ ok: false, fields: ["contract"] });
  });

  test("only a bare address: nothing a mail service would read as a name or as two people", () => {
    for (const email of ["Look here <mari@example.com>", "look.example<mari@example.com>", "mari@example.com,jaan@example.com", "mari@example.com;x@y.ee", '"mari"@example.com']) {
      expect(parseStatement({ ...typed, email }), email).toEqual({ ok: false, fields: ["email"] });
    }
    expect(parseStatement({ ...typed, email: "mari.näide+pood@näide.ee" }).ok).toBe(true);
  });

  test("every wrong field is named, too long counts as wrong", () => {
    expect(parseStatement({})).toEqual({ ok: false, fields: ["name", "contract", "email"] });
    expect(parseStatement({ name: "a".repeat(WITHDRAW_NAME_MAX + 1), contract: "b".repeat(WITHDRAW_CONTRACT_MAX + 1), email: "mari" })).toEqual({ ok: false, fields: ["name", "contract", "email"] });
  });
});

describe("the statement", () => {
  test("order numbers are found however they are typed", () => {
    expect(referencesIn("SG-12345678", "SG-")).toEqual(["SG-12345678"]);
    expect(referencesIn("sg 12345678", "SG-")).toEqual(["SG-12345678"]);
    expect(referencesIn("tellimused 12345678 ja SG-87654321, 12345678", "SG-")).toEqual(["SG-12345678", "SG-87654321"]);
    expect(referencesIn("kinkekaart 25 €, ostsin 29.12.2026", "SG-")).toEqual([]);
  });

  test("finds the order and writes down what the right was then", async () => {
    const now = at("2026-12-30T12:32:00Z");
    const { user, order } = await buyCard({ now: at("2026-12-29T10:00:00Z") });
    const { withdrawal, again } = await send(statement({ contract: `number on ${order.reference.toLowerCase()}`, email: user.email }), now);
    expect(again).toBe(false);
    expect(withdrawal).toMatchObject({ orderId: order.id, right: "yes", createdAt: now, handledAt: null, confirmedAt: null });
    expect(withdrawal.rightUntil?.toISOString()).toBe("2027-01-12T21:59:59.999Z");
    expect(await isBuyers(db, withdrawal)).toBe(true);
  });

  test("a pack opened at once is written down too, and says so", async () => {
    const { user, order } = await buyPack();
    const { withdrawal } = await send(statement({ contract: order.reference, email: user.email }));
    expect(withdrawal).toMatchObject({ orderId: order.id, right: "opened", rightUntil: null });
  });

  test("no such order, or none named: still written down", async () => {
    const { withdrawal } = await send(statement({ contract: "SG-99999999", email: "nobody@example.com" }));
    expect(withdrawal).toMatchObject({ orderId: null, right: "unknown", rightUntil: null });
    expect(await isBuyers(db, withdrawal)).toBe(false);
  });

  test("another address than the order's: found, but not taken for the buyer", async () => {
    const { order } = await buyCard();
    const { withdrawal } = await send(statement({ contract: order.reference, email: "other@example.com" }));
    expect(withdrawal.orderId).toBe(order.id);
    expect(await isBuyers(db, withdrawal)).toBe(false);
  });

  test("of two orders named, the one bought with this address", async () => {
    const theirs = await buyCard();
    const own = await buyCard();
    const { withdrawal } = await send(statement({ contract: `${theirs.order.reference} ${own.order.reference}`, email: own.user.email }));
    expect(withdrawal.orderId).toBe(own.order.id);
  });

  test("a second tap is the same statement; an hour later, or other words, a new one", async () => {
    const now = new Date();
    const s = statement({ email: "twice@example.com" });
    const [a, b] = await Promise.all([send(s, now), send(s, now)]);
    expect(a.withdrawal.id).toBe(b.withdrawal.id);
    expect([a.again, b.again].sort()).toEqual([false, true]);
    expect((await send({ ...s, contract: "SG-11112222" }, now)).again).toBe(false);
    expect((await send(s, new Date(now.getTime() + 3_600_000))).again).toBe(false);
    expect(await db.select().from(withdrawals).where(eq(withdrawals.email, s.email))).toHaveLength(3);
  });

  test("changes nothing else: the order stays paid, the card and the present's link keep working", async () => {
    const { user, order } = await buyCard();
    await send(statement({ contract: order.reference, email: user.email }));
    expect((await db.select().from(orders).where(eq(orders.id, order.id)))[0].status).toBe("paid");
    expect((await giftCardOfOrder(db, order.id))?.voidedAt).toBeNull();

    const buyer = await makeUser(db);
    const pack = await makePack(db, { priceCents: 690 });
    const present = await placePresentOrder(db, {
      user: buyer,
      packs: [pack],
      priceCents: 690,
      present: { recipientEmail: null, senderName: "Mark", message: null, sendAt: null },
      provider: "mock",
      locale: "et",
      prefix: "SG-",
    });
    await pay(present);
    await send(statement({ contract: present.reference, email: buyer.email }));
    const { token } = (await presentOfOrder(db, present.id))!;
    expect((await openPresent(db, token, await makeUser(db), "et")).kind).toBe("done");
  });
});

describe("after it came", () => {
  test("the oldest open one is first, and a refund of its order closes it", async () => {
    await db.delete(withdrawals);
    const { user, order } = await buyCard();
    const first = await send(statement({ contract: order.reference, email: user.email }), new Date(Date.now() - DAY));
    const second = await send(statement({ contract: "kinkekaart", email: "b@example.com" }));
    expect((await listWithdrawals(db)).rows.map((r) => r.withdrawal.id)).toEqual([first.withdrawal.id, second.withdrawal.id]);
    expect((await refundOrder(db, order.id)).ok).toBe(true);
    expect((await listWithdrawals(db)).rows.map((r) => r.withdrawal.id)).toEqual([second.withdrawal.id]);
  });

  test("a deleted account keeps its statement", async () => {
    const { user, order } = await buyCard();
    const { withdrawal } = await send(statement({ contract: order.reference, email: user.email }));
    await db.delete(users).where(eq(users.id, user.id));
    expect((await db.select().from(withdrawals).where(eq(withdrawals.id, withdrawal.id)))[0].orderId).toBe(order.id);
  });
});
