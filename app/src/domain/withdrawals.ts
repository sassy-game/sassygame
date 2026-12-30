import { and, asc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { mailLog, orders, withdrawals } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { pg } from "./admin/db";
import { cleanText, tallinnDayStart } from "./admin/form";
import { isEmail, normalizeEmail } from "./email";
import { paidOrdersOf, type Order } from "./orders";

// "Taganen lepingust" (VÕS § 56⁴): the function a web shop must offer for as long as a purchase can be withdrawn from.
// Anyone can send the statement, signed in or not, and it is never refused: the law counts any clear statement, so what
// cannot be matched with an order is for the owner to look at. The page says the same whatever was typed, so it tells
// nobody whether an order exists or whose it is. Nothing here gives money back or stops a card: the owner does.

export type Withdrawal = typeof withdrawals.$inferSelect;

/** Days a purchase can be withdrawn from (VÕS § 56 lg 1), and days the shop has to give the money back (§ 56¹ lg 1). */
export const WITHDRAW_DAYS = 14;
export const REFUND_DAYS = 14;

/** The end of the 14th day after the day of `from`, in Estonian time: bought on 29 December, until the end of 12 January. */
const lastMoment = (from: Date, days: number) => new Date(tallinnDayStart(from, days + 1).getTime() - 1);
export const withdrawUntil = (paidAt: Date) => lastMoment(paidAt, WITHDRAW_DAYS);
/** The day the money must be back by, counted from the day the statement came. */
export const refundBy = (sentAt: Date) => lastMoment(sentAt, REFUND_DAYS);

// ---------------------------------------------------------------- the right

export type Right =
  /** Can be withdrawn from until then; `late`: that moment had passed. */
  | { kind: "yes" | "late"; until: Date }
  /** A pack the buyer asked to open at once, knowing that the right ends with it. */
  | { kind: "opened" }
  | { kind: "refunded" }
  | { kind: "unpaid" };
export type RightKind = Withdrawal["right"];

/**
 * Could this order be withdrawn from at `at`? The right to a pack opened at once is gone only when all three are there
 * (§ 53 lg 4 p 7¹): the buyer asked for it, knew what it meant (the checkout's one tick says both), and has the letter
 * that confirms it. Until that letter has gone out, the right stays. A gift card and a present have no such tick.
 */
export function rightOf(order: Pick<Order, "kind" | "status" | "immediateAccessAt" | "paidAt">, letterSentAt: Date | null, at = new Date()): Right {
  if (order.status === "refunded") return { kind: "refunded" };
  if (order.status !== "paid" || !order.paidAt) return { kind: "unpaid" };
  if (order.kind === "packs" && order.immediateAccessAt && letterSentAt && letterSentAt <= at) return { kind: "opened" };
  const until = withdrawUntil(order.paidAt);
  return { kind: at <= until ? "yes" : "late", until };
}

const rightColumns = { id: orders.id, kind: orders.kind, status: orders.status, immediateAccessAt: orders.immediateAccessAt, paidAt: orders.paidAt, letterSentAt: mailLog.sentAt };

/** The right to each of these orders now. */
export async function rightsOf(db: Q, orderIds: readonly string[], at = new Date()): Promise<Map<string, Right>> {
  if (!orderIds.length) return new Map();
  const rows = await db
    .select(rightColumns)
    .from(orders)
    .leftJoin(mailLog, and(eq(mailLog.key, sql`'order:' || ${orders.id}::text`), eq(mailLog.status, "sent")))
    .where(inArray(orders.id, [...orderIds]));
  return new Map(rows.map((r) => [r.id, rightOf(r, r.letterSentAt, at)]));
}

/** A person's own purchases that money was paid for, newest first, each with its right: the page's list and Konto. */
export async function purchasesOf(db: Q, userId: string, at = new Date()) {
  const list = (await paidOrdersOf(db, userId)).filter((o) => o.amountCents + o.giftCardCents > 0);
  const rights = await rightsOf(db, list.map((o) => o.id), at);
  return list.map((o) => ({ ...o, right: rights.get(o.id) ?? ({ kind: "unpaid" } as Right) }));
}

// ---------------------------------------------------------------- the statement

export const WITHDRAW_NAME_MAX = 100;
export const WITHDRAW_CONTRACT_MAX = 300;
export type WithdrawField = "name" | "contract" | "email";
export type Statement = { name: string; contract: string; email: string };

/** The form as typed. `pick`: the purchase a signed-in buyer chose; "other": they write which one it is. */
export function parseStatement(input: Record<string, unknown>): { ok: true; statement: Statement } | { ok: false; fields: WithdrawField[] } {
  const line = (v: unknown) => cleanText(v).replace(/\s+/g, " ");
  const pick = line(input.pick);
  const statement = {
    name: line(input.name),
    contract: pick && pick !== "other" ? pick : line(input.contract),
    email: normalizeEmail(cleanText(input.email)),
  };
  const fields: WithdrawField[] = [];
  if (!statement.name || statement.name.length > WITHDRAW_NAME_MAX) fields.push("name");
  if (!statement.contract || statement.contract.length > WITHDRAW_CONTRACT_MAX) fields.push("contract");
  if (!isEmail(statement.email)) fields.push("email");
  return fields.length ? { ok: false, fields } : { ok: true, statement };
}

/** The order numbers in what was typed: "SG-12345678", "sg 12345678", "tellimus 12345678, kinkekaart". */
export function referencesIn(contract: string, prefix: string): string[] {
  const numbers = contract.match(/(?<!\d)\d{6,12}(?!\d)/g) ?? [];
  return [...new Set(numbers)].slice(0, 5).map((n) => prefix + n);
}

/** The order the statement is about: of several named, the one bought with the same address. */
async function orderIn(db: Q, s: Statement, prefix: string) {
  const references = referencesIn(s.contract, prefix);
  if (!references.length) return null;
  const rows = await db
    .select({ ...rightColumns, email: orders.email, reference: orders.reference })
    .from(orders)
    .leftJoin(mailLog, and(eq(mailLog.key, sql`'order:' || ${orders.id}::text`), eq(mailLog.status, "sent")))
    .where(inArray(orders.reference, references));
  rows.sort((a, b) => references.indexOf(a.reference) - references.indexOf(b.reference));
  return rows.find((r) => r.email === s.email) ?? rows[0] ?? null;
}

/** The same statement sent again this soon (a second tap, a reload) is the one that came already. */
const REPEAT_MS = 10 * 60_000;

/**
 * Writes the statement down, with what the shop knew of its order at that moment (the log of letters, which tells whether
 * the right had ended, is not kept for ever). `again`: it had come already.
 */
export async function recordWithdrawal(db: Q, s: Statement, d: { locale: Locale; prefix: string }, now = new Date()): Promise<{ withdrawal: Withdrawal; again: boolean }> {
  return pg(db).transaction(async (tx) => {
    const t = tx as unknown as Q;
    await t.execute(sql`select pg_advisory_xact_lock(hashtext(${"withdraw:" + s.email}))`);
    const [same] = await t
      .select()
      .from(withdrawals)
      .where(and(eq(withdrawals.email, s.email), eq(withdrawals.name, s.name), eq(withdrawals.contract, s.contract), gte(withdrawals.createdAt, new Date(now.getTime() - REPEAT_MS))))
      .limit(1);
    if (same) return { withdrawal: same, again: true };
    const order = await orderIn(t, s, d.prefix);
    const right = order && rightOf(order, order.letterSentAt, now);
    const [withdrawal] = await tx
      .insert(withdrawals)
      .values({ ...s, locale: d.locale, orderId: order?.id ?? null, right: right?.kind ?? "unknown", rightUntil: right && "until" in right ? right.until : null, createdAt: now })
      .returning();
    return { withdrawal, again: false };
  });
}

/** Was it sent from the address its order was bought with? Then its letter is as sure of its place as a purchase letter. */
export async function isBuyers(db: Q, w: Pick<Withdrawal, "orderId" | "email">): Promise<boolean> {
  if (!w.orderId) return false;
  const [order] = await db.select({ email: orders.email }).from(orders).where(eq(orders.id, w.orderId)).limit(1);
  return order?.email === w.email;
}

/** An order marked refunded answers the statements about it: they are done. */
export async function closeWithdrawalsOf(t: Q, orderId: string, now = new Date()): Promise<void> {
  await t.update(withdrawals).set({ handledAt: now }).where(and(eq(withdrawals.orderId, orderId), isNull(withdrawals.handledAt)));
}

/** Statements the owner has not dealt with yet, the oldest first: its money is due first. */
export async function openWithdrawals(db: Q, limit = 5): Promise<Withdrawal[]> {
  return db.select().from(withdrawals).where(isNull(withdrawals.handledAt)).orderBy(asc(withdrawals.createdAt)).limit(limit);
}
