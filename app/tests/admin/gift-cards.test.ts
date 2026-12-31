import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { giftCards } from "@/db/schema";
import { dashboard } from "@/domain/admin/dashboard";
import { giftCardByCode, giftState, giveGiftCard, listGiftCards, saveGiftCard, saveGiftShop, stopGiftCard } from "@/domain/admin/gift-cards";
import { grantOrderPack, listOrders, refundOrder } from "@/domain/admin/orders";
import { creatorSalesReport } from "@/domain/admin/reports";
import { searchEverywhere } from "@/domain/admin/search";
import { usersDetails } from "@/domain/admin/users";
import { checkGiftCard, giftCardOfOrder, giftSendDays, loadGiftSettings } from "@/domain/gift-cards";
import { giftCodeIn } from "@/domain/gift-code";
import { markPaid, placeGiftCardOrder, placeOrder } from "@/domain/orders";
import type { Mail } from "@/server/mail";
import { MAX_ATTEMPTS, sendDueGiftMails, sendGiftMail } from "@/server/mails/send";
import { makePack, makeTestDb, makeUser } from "../helpers/db";
import { makeCreator } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const typed = { amount: "25", email: "Friend@Example.com", sender: "SASSYGAME", message: "", sendOn: "", locale: "ru", note: "vabandus" };
async function give(over: Partial<typeof typed> = {}) {
  const r = await giveGiftCard(db, { ...typed, ...over });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
}
const base = { provider: "mock", locale: "et" as const, prefix: "SG-" };
const gift = { amountCents: 2500, recipientEmail: "liis@example.com", senderName: "Mark", message: null, sendAt: null };

describe("Kingi kaart", () => {
  test("a card that works at once, without an order", async () => {
    const card = await give({ amount: "12,50" });
    expect(card).toMatchObject({ amountCents: 1250, balanceCents: 1250, recipientEmail: "friend@example.com", locale: "ru", note: "vabandus", orderId: null });
    expect(await checkGiftCard(db, card.code, { userId: "", packIds: [] })).toMatchObject({ ok: true });
  });

  test("every wrong field is told under itself", async () => {
    const r = await giveGiftCard(db, { ...typed, amount: "0,50", email: "friend", sender: " ", message: "x".repeat(301), sendOn: "2020-01-01", note: "x".repeat(301) });
    expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual(["amount", "email", "message", "note", "sendOn", "sender"]);
    for (const amount of ["", "abc", "501", "25,555"]) expect(await giveGiftCard(db, { ...typed, amount })).toMatchObject({ ok: false, errors: { amount: expect.any(String) } });
  });

  test("a day ahead is kept for its letter", async () => {
    const { max } = giftSendDays();
    expect((await give({ sendOn: max })).sendAt).not.toBeNull();
  });

  test("stopping it: once, and only a given one", async () => {
    const card = await give();
    expect(await stopGiftCard(db, card.id)).toMatchObject({ ok: true });
    expect(await stopGiftCard(db, card.id)).toMatchObject({ ok: false });
    expect(await checkGiftCard(db, card.code, { userId: "", packIds: [] })).toEqual({ ok: false, problem: "giftVoided" });

    const user = await makeUser(db);
    const order = await placeGiftCardOrder(db, { ...base, user, gift });
    await markPaid(db, order.reference, { amountCents: 2500, currency: "EUR" });
    expect(await stopGiftCard(db, (await giftCardOfOrder(db, order.id))!.id)).toMatchObject({ ok: false });
  });

  test("a mistyped address is put right; a wrong one is refused", async () => {
    const card = await give();
    expect(await saveGiftCard(db, card.id, { recipientEmail: " Uus@Example.com ", note: "" })).toMatchObject({ ok: true });
    expect((await db.select().from(giftCards).where(eq(giftCards.id, card.id)))[0]).toMatchObject({ recipientEmail: "uus@example.com", note: null });
    expect(await saveGiftCard(db, card.id, { recipientEmail: "uus", note: "" })).toMatchObject({ ok: false, errors: { recipientEmail: expect.any(String) } });
  });

  test("put right after its letter went: a new code, and a letter of its own; once spent from, the code stays", async () => {
    const read = async (id: string) => (await db.select().from(giftCards).where(eq(giftCards.id, id)))[0];
    const sent: Mail[] = [];
    const send = async (_: unknown, mail: Mail) => (sent.push(mail), { ok: true as const });
    const card = await give();
    // before any letter the code is nobody's yet
    await saveGiftCard(db, card.id, { recipientEmail: "vale@example.com", note: "" });
    expect((await read(card.id)).code).toBe(card.code);
    expect(await sendGiftMail(db, card.id, send)).toBe("sent");
    // the note alone changes nothing about the letter
    await saveGiftCard(db, card.id, { recipientEmail: "vale@example.com", note: "sõber" });
    expect(await read(card.id)).toMatchObject({ code: card.code, note: "sõber", sentAt: expect.any(Date) });

    await saveGiftCard(db, card.id, { recipientEmail: "oige@example.com", note: "sõber" });
    const fixed = await read(card.id);
    expect(fixed.code).not.toBe(card.code);
    expect(fixed.sentAt).toBeNull();
    await sendDueGiftMails(db, send);
    const theirs = sent.filter((m) => m.to === "oige@example.com");
    expect(theirs).toHaveLength(1);
    expect(theirs[0].text).toContain(fixed.code);
    expect(theirs[0].text).not.toContain(card.code);
    expect(sent.filter((m) => m.to === "vale@example.com")).toHaveLength(1);

    await db.update(giftCards).set({ balanceCents: fixed.amountCents - 100 }).where(eq(giftCards.id, card.id));
    await saveGiftCard(db, card.id, { recipientEmail: "kolmas@example.com", note: "" });
    expect(await read(card.id)).toMatchObject({ code: fixed.code, recipientEmail: "kolmas@example.com", sentAt: expect.any(Date) });
  });

  test("a checkout begun with the old code takes nothing from the new card", async () => {
    const card = await give({ amount: "5" });
    await sendGiftMail(db, card.id, async () => ({ ok: true as const }));
    const [user, pack] = [await makeUser(db), await makePack(db, { priceCents: 690 })];
    const placed = await placeOrder(db, { ...base, user, pack, codeInput: "", cardInput: card.code });
    if (placed.kind !== "pending") throw new Error(placed.kind);
    await saveGiftCard(db, card.id, { recipientEmail: "liisi@example.com", note: "" });
    expect(await checkGiftCard(db, card.code, { userId: "", packIds: [] })).toMatchObject({ ok: false, problem: "giftVoided" });

    expect(await markPaid(db, placed.order.reference, { amountCents: 190, currency: "EUR" })).toMatchObject({ kind: "short" });
    const [now] = await db.select().from(giftCards).where(eq(giftCards.id, card.id));
    expect(now).toMatchObject({ balanceCents: 500, voidedAt: null, recipientEmail: "liisi@example.com" });
    expect(await checkGiftCard(db, now.code, { userId: "", packIds: [] })).toMatchObject({ ok: true, availableCents: 500 });
  });

  test("a letter that never went out is on the overview until it does", async () => {
    const card = await give();
    const fail = async () => ({ ok: false as const, reason: "failed" as const });
    await sendGiftMail(db, card.id, fail);
    const lost = async () => (await dashboard(db)).attention.filter((a) => a.kind === "letter").map((a) => a.id);
    expect(await lost()).not.toContain(card.id);
    // told at the second failure; the morning runs go on trying
    await sendGiftMail(db, card.id, fail);
    expect(await lost()).toContain(card.id);
    for (let i = 2; i < MAX_ATTEMPTS; i++) await sendGiftMail(db, card.id, fail);
    expect(await lost()).toContain(card.id);
    expect((await listGiftCards(db, undefined, card.id)).rows[0].letterLost).toBe(true);
    // the owner sends it again
    await sendGiftMail(db, card.id, async () => ({ ok: true as const }), new Date(), true);
    expect(await lost()).not.toContain(card.id);
    expect((await listGiftCards(db, undefined, card.id)).rows[0].letterLost).toBe(false);
  });
});

test("the state of a card", () => {
  const now = new Date("2027-01-10T12:00:00Z");
  const card = { voidedAt: null, balanceCents: 100, expiresAt: new Date("2027-02-01T00:00:00Z") };
  expect(giftState(card, now)).toBe("live");
  expect(giftState({ ...card, balanceCents: 0 }, now)).toBe("used");
  expect(giftState({ ...card, expiresAt: now }, now)).toBe("expired");
  expect(giftState({ ...card, voidedAt: now, balanceCents: 0 }, now)).toBe("void");
});

describe("Summad poes", () => {
  test("smallest first, each once, empty rows left out", async () => {
    expect(await saveGiftShop(db, { enabled: "on", amounts: ["50", "", "7,50", "50"] })).toMatchObject({ ok: true });
    expect(await loadGiftSettings(db)).toEqual({ enabled: true, amounts: [750, 5000] });
  });

  test("something that cannot be sold changes nothing", async () => {
    for (const amounts of [[], [""], ["0"], ["9999"], ["kümme"], ["1", "2", "3", "4", "5", "6", "7"]]) expect(await saveGiftShop(db, { enabled: "on", amounts })).toMatchObject({ ok: false, errors: { amounts: expect.any(String) } });
    expect((await loadGiftSettings(db)).amounts).toEqual([750, 5000]);
  });

  test("off sale without losing the amounts", async () => {
    await saveGiftShop(db, { amounts: ["10", "25"] });
    expect(await loadGiftSettings(db)).toEqual({ enabled: false, amounts: [1000, 2500] });
  });
});

describe("a bought card everywhere else in the admin", () => {
  test("listed with its order and what it paid for; money counts once, when the card is bought", async () => {
    const before = await dashboard(db);
    const creator = await makeCreator(db, { commissionPercent: 10 });
    const buyer = await makeUser(db, "mark@example.com");
    const friend = await makeUser(db, "liis@example.com");
    const pack = await makePack(db, { priceCents: 690 });
    const order = await placeGiftCardOrder(db, { ...base, user: buyer, gift, refSlug: creator.slug });
    // not paid for yet: not a card yet
    expect((await listGiftCards(db, order.reference)).rows).toHaveLength(0);
    await markPaid(db, order.reference, { amountCents: 2500, currency: "EUR" });
    const card = (await giftCardOfOrder(db, order.id))!;
    const r = await placeOrder(db, { ...base, user: friend, pack, cardInput: card.code, refSlug: creator.slug });
    expect(r.kind).toBe("granted");

    const [row] = (await listGiftCards(db, order.reference)).rows;
    expect(row).toMatchObject({ card: { balanceCents: 1810 }, order: { email: "mark@example.com" }, uses: [{ amountCents: 690, email: "liis@example.com", returnedAt: null }] });
    for (const q of [card.code, card.code.replaceAll("-", "").toLowerCase(), "liis@", "Mark"]) expect((await listGiftCards(db, q)).rows.map((x) => x.card.id)).toContain(card.id);
    // a link to a card names it by its id: the code is as good as money, so it stays out of addresses
    const hit = (await searchEverywhere(db, card.code)).find((h) => h.kind === "gift")!;
    expect(hit.href).toContain(card.id);
    expect(hit.href).not.toContain(card.code);
    expect((await listGiftCards(db, undefined, card.id)).rows.map((x) => x.card.id)).toEqual([card.id]);

    const after = await dashboard(db);
    expect(after.today.cents - before.today.cents).toBe(2500);
    expect((await creatorSalesReport(db, { creatorId: creator.id })).totals).toMatchObject({ orders: 2, revenueCents: 2500, commissionCents: 250 });
    // a person's orders name it too (they have no pack)
    expect((await usersDetails(db, [buyer.id])).get(buyer.id)!.orders).toMatchObject([{ packTitle: null, order: { kind: "gift_card" } }]);

    const [listed] = (await listOrders(db, { q: order.reference })).rows;
    expect(listed).toMatchObject({ bundle: false, packs: [], bought: { id: card.id }, used: null });
    expect(await grantOrderPack(db, order.id)).toMatchObject({ ok: false });
    expect(await refundOrder(db, order.id)).toMatchObject({ ok: true, message: expect.stringContaining("Sellest oli juba kasutatud") });
    expect(giftState((await listGiftCards(db, card.code)).rows[0].card)).toBe("void");
  });
});

describe("finding a card by its code", () => {
  test("a code is told from an order number, a name and an address", () => {
    const sure = { kind: "whole", code: "SG-7KQ4-M9XP", sure: true };
    for (const q of ["SG-7KQ4-M9XP", "sg7kq4m9xp", " SG 7KQ4 M9XP ", "SG\u20117KQ4\u2013M9XP", "SG-7KQ4-M9XPQ"]) expect(giftCodeIn(q), q).toEqual(sure);
    // may be something else too: looked up as a code first, and only then searched for as words
    for (const q of ["7KQ4-M9XP", "7kq4m9xp", "kood SG-7KQ4-M9XP"]) expect(giftCodeIn(q), q).toEqual({ ...sure, sure: false });
    expect(giftCodeIn("SG-34679346")).toEqual({ kind: "whole", code: "SG-3467-9346", sure: false });
    expect(giftCodeIn("Margaret")).toMatchObject({ kind: "whole", sure: false });
    for (const q of ["SG-7K", "SG-7KQ4-M9X", "7KQ4-M9X", "SG-7KQ4-M9XO"]) expect(giftCodeIn(q), q).toEqual({ kind: "part" });
    for (const q of ["", "SG", "SG-1042", "SG-59628530", "SGL-45143986", "mari@example.com", "M9XP", "Mari Maasikas"]) expect(giftCodeIn(q), q).toBeNull();
  });

  test("the whole code only, and only a card that is in use", async () => {
    const card = await give();
    expect(await giftCardByCode(db, card.code.toLowerCase().replaceAll("-", " "))).toBe(card.id);
    expect(await giftCardByCode(db, card.code.slice(0, 7))).toBeNull();
    await db.update(giftCards).set({ activatedAt: null }).where(eq(giftCards.id, card.id));
    expect(await giftCardByCode(db, card.code)).toBeNull();
  });
});
