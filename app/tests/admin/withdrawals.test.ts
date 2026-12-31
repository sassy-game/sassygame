import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { orders, withdrawals } from "@/db/schema";
import { dashboard, navCounts } from "@/domain/admin/dashboard";
import { listWithdrawals, markWithdrawal, moneyDue, saveWithdrawalNote, waitingWithdrawals, withdrawalCounts } from "@/domain/admin/withdrawals";
import { listOrders, refundOrder } from "@/domain/admin/orders";
import { markPaid, placeGiftCardOrder } from "@/domain/orders";
import { parseStatement, recordWithdrawal, refundBy } from "@/domain/withdrawals";
import { sendOrderMail, sendWithdrawalMail } from "@/server/mails/send";
import { makeTestDb, makeUser } from "../helpers/db";

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});

const DAY = 86_400_000;
const gift = { amountCents: 2500, recipientEmail: "liis@example.com", senderName: "Mark", message: null, sendAt: null };

async function buyCard(email = "mark@example.com") {
  const user = await makeUser(db, email);
  const order = await placeGiftCardOrder(db, { user, gift, provider: "mock", locale: "et", prefix: "SG-" });
  await markPaid(db, order.reference, { amountCents: 2500, currency: "EUR" });
  return { user, order };
}
async function withdraw(contract: string, email = "mark@example.com", at = new Date()) {
  const read = parseStatement({ pick: "", name: "Mark Mets", contract, email });
  if (!read.ok) throw new Error(read.fields.join());
  return (await recordWithdrawal(db, read.statement, { locale: "et", prefix: "SG-" }, at)).withdrawal;
}

describe("Taganemised", () => {
  test("a confirmation or a buyer's letter that fails twice is on the overview until it goes", async () => {
    const { order } = await buyCard();
    const w = await withdraw(order.reference);
    const fail = async () => ({ ok: false as const, reason: "failed" as const });
    const told = async () => (await dashboard(db)).attention.filter((a) => a.kind === "confirmations" || a.kind === "buyerLetters");
    await sendWithdrawalMail(db, w.id, fail);
    await sendOrderMail(db, order.id, fail);
    expect(await told()).toEqual([]);
    await sendWithdrawalMail(db, w.id, fail);
    await sendOrderMail(db, order.id, fail);
    expect(await told()).toEqual([{ kind: "confirmations", count: 1 }, { kind: "buyerLetters", references: [order.reference] }]);
    expect((await listWithdrawals(db)).rows[0].letterLost).toBe(true);
    const sent = async () => ({ ok: true as const });
    await sendWithdrawalMail(db, w.id, sent);
    await sendOrderMail(db, order.id, sent);
    expect(await told()).toEqual([]);
    expect((await listWithdrawals(db)).rows[0].letterLost).toBe(false);
  });

  test("the orders of one person are found by the statement's or the account's id", async () => {
    const { user, order } = await buyCard();
    await buyCard("teine@example.com");
    const w = await withdraw("ei mäleta numbrit");
    const found = async (filter: Parameters<typeof listOrders>[1]) => (await listOrders(db, filter)).rows.map((r) => r.order.reference);
    expect(await found({ statement: w.id })).toEqual([order.reference]);
    expect(await found({ account: user.id })).toEqual([order.reference]);
    expect(await found({})).toHaveLength(2);
  });

  test("a statement stands beside its order, with what the owner needs to decide", async () => {
    const { order } = await buyCard();
    const w = await withdraw(order.reference);
    const { rows, more } = await listWithdrawals(db);
    expect(more).toBe(false);
    expect(rows).toMatchObject([{ withdrawal: { id: w.id, right: "yes" }, order: { reference: order.reference, email: "mark@example.com", status: "paid" }, card: { amountCents: 2500, balanceCents: 2500 } }]);
    expect(moneyDue(w, "paid")).toEqual(refundBy(w.createdAt));
  });

  test("one whose order is not found is listed too, and may still be owed", async () => {
    const w = await withdraw("kinkekaart jõuludeks");
    const [row] = (await listWithdrawals(db)).rows;
    expect(row).toMatchObject({ withdrawal: { right: "unknown", contract: "kinkekaart jõuludeks" }, order: null, card: null });
    expect(moneyDue(w, null)).toEqual(refundBy(w.createdAt));
  });

  test("no day for the money when there was no right to it, or when it is back", () => {
    const createdAt = new Date();
    for (const right of ["late", "opened", "unpaid", "refunded"] as const) expect(moneyDue({ right, createdAt }, "paid"), right).toBeNull();
    expect(moneyDue({ right: "yes", createdAt }, "refunded")).toBeNull();
  });

  test("new ones oldest first, done and all newest first, each with its count", async () => {
    const now = Date.now();
    const a = await withdraw("esimene", "a@example.com", new Date(now - 3 * DAY));
    const b = await withdraw("teine", "b@example.com", new Date(now - 2 * DAY));
    const c = await withdraw("kolmas", "c@example.com", new Date(now - DAY));
    const ids = async (view: "new" | "done" | "all") => (await listWithdrawals(db, view)).rows.map((r) => r.withdrawal.id);
    expect(await ids("new")).toEqual([a.id, b.id, c.id]);
    await markWithdrawal(db, a.id, true);
    await markWithdrawal(db, b.id, true);
    expect(await ids("new")).toEqual([c.id]);
    expect(await ids("done")).toEqual([b.id, a.id]);
    expect(await ids("all")).toEqual([c.id, b.id, a.id]);
    expect(await withdrawalCounts(db)).toEqual({ new: 1, done: 2, all: 3 });
  });

  test("marking it done and back changes nothing but the mark", async () => {
    const { order } = await buyCard();
    const w = await withdraw(order.reference);
    expect(await markWithdrawal(db, w.id, true)).toMatchObject({ ok: true });
    expect((await db.select().from(withdrawals).where(eq(withdrawals.id, w.id)))[0].handledAt).not.toBeNull();
    expect((await db.select().from(orders).where(eq(orders.id, order.id)))[0].status).toBe("paid");
    expect(await markWithdrawal(db, w.id, false)).toMatchObject({ ok: true });
    expect((await db.select().from(withdrawals).where(eq(withdrawals.id, w.id)))[0]).toEqual(w);
    expect(await markWithdrawal(db, crypto.randomUUID(), true)).toMatchObject({ ok: false });
  });

  test("marking the order refunded closes its statement", async () => {
    const { order } = await buyCard();
    const w = await withdraw(order.reference);
    await refundOrder(db, order.id);
    expect((await listWithdrawals(db)).rows).toEqual([]);
    expect((await listWithdrawals(db, "done")).rows).toMatchObject([{ withdrawal: { id: w.id }, order: { status: "refunded" } }]);
  });

  test("the note is kept, emptied, and no longer than the field", async () => {
    const w = await withdraw("midagi");
    const note = async () => (await db.select().from(withdrawals).where(eq(withdrawals.id, w.id)))[0].note;
    expect(await saveWithdrawalNote(db, w.id, { note: "  kirjutasin ostjale " })).toMatchObject({ ok: true });
    expect(await note()).toBe("kirjutasin ostjale");
    expect(await saveWithdrawalNote(db, w.id, { note: "x".repeat(301) })).toMatchObject({ ok: false, errors: { note: expect.any(String) } });
    expect(await saveWithdrawalNote(db, w.id, { note: " " })).toMatchObject({ ok: true });
    expect(await note()).toBeNull();
  });

  test("the menu counts the new ones, and Ülevaade names them first with the day the money is due", async () => {
    expect((await navCounts(db)).withdrawals).toBe(0);
    expect((await dashboard(db)).attention.some((a) => a.kind === "withdrawals")).toBe(false);
    const now = Date.now();
    const { order } = await buyCard();
    // nothing is due for an order that was never paid, however old
    const unpaid = await placeGiftCardOrder(db, { user: await makeUser(db, "x@example.com"), gift, provider: "mock", locale: "et", prefix: "SG-" });
    await withdraw(unpaid.reference, "x@example.com", new Date(now - 5 * DAY));
    const w = await withdraw(order.reference, "mark@example.com", new Date(now + 1000));
    expect((await navCounts(db)).withdrawals).toBe(2);
    expect((await dashboard(db)).attention[0]).toEqual({ kind: "withdrawals", count: 2, due: refundBy(w.createdAt) });
    await markWithdrawal(db, w.id, true);
    expect(await waitingWithdrawals(db)).toEqual({ count: 1, due: null });
  });
});
