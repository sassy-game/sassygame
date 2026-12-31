import { and, asc, desc, eq, gt, gte, isNotNull, isNull, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Q } from "@/db/client";
import { giftCards, mailLog, orders, presents, withdrawals } from "@/db/schema";

// Letters that did not reach the person they are for. The morning runs try each a few times more (MAIL_ATTEMPTS), but once
// a second try has failed somebody should know: a gift for a certain day cannot wait for the fifth.

const TOLD_AFTER = 2;

const notGone = sql`(${mailLog.attempts} >= ${TOLD_AFTER} and (${mailLog.status} = 'failed' or (${mailLog.status} = 'sending' and ${mailLog.updatedAt} < now() - interval '10 minutes')))`;

/** True beside `mail_log` joined by the letter's key: it failed again, and nothing has gone out since. */
export const letterLost = (sentAt: AnyPgColumn) => sql<boolean>`coalesce(${sentAt} is null and ${notGone}, false)`;

export const giftLetterLog = eq(mailLog.key, sql`'gift:' || ${giftCards.id}::text`);
export const withdrawalLetterLog = eq(mailLog.key, sql`'withdrawal:' || ${withdrawals.id}::text`);
export const presentLetterLog = eq(mailLog.key, sql`'present:' || ${presents.id}::text`);

export type LostLetter = { kind: "letter"; what: "card"; id: string } | { kind: "letter"; what: "present"; id: string; reference: string };

/** The ones that still can and should go out, the oldest first. */
export async function lostLetters(db: Q, now = new Date()): Promise<LostLetter[]> {
  const [cards, gifts] = await Promise.all([
    db
      .select({ id: giftCards.id })
      .from(giftCards)
      .innerJoin(mailLog, giftLetterLog)
      .where(and(isNotNull(giftCards.activatedAt), isNull(giftCards.voidedAt), gt(giftCards.expiresAt, now), letterLost(giftCards.sentAt)))
      .orderBy(asc(giftCards.createdAt)),
    db
      .select({ id: presents.id, reference: orders.reference })
      .from(presents)
      .innerJoin(mailLog, presentLetterLog)
      .innerJoin(orders, eq(orders.id, presents.orderId))
      .where(and(isNotNull(presents.activatedAt), isNull(presents.voidedAt), isNull(presents.openedAt), gt(presents.expiresAt, now), letterLost(presents.sentAt)))
      .orderBy(asc(presents.createdAt)),
  ]);
  return [...cards.map((c) => ({ kind: "letter" as const, what: "card" as const, ...c })), ...gifts.map((p) => ({ kind: "letter" as const, what: "present" as const, ...p }))];
}

/** A buyer's own letter is news for so long; a withdrawal's confirmation for as long as the morning run tries (send.ts). */
const DAYS = { order: 14, withdrawal: 30 };

/** Buyers' letters about a purchase, and confirmations of a withdrawal, that did not go out: the orders, the newest first, and how many statements. */
export async function failedLetters(db: Q, now = new Date()): Promise<{ orders: string[]; withdrawals: number }> {
  const since = (days: number) => new Date(now.getTime() - days * 86_400_000);
  const [bought, left] = await Promise.all([
    db
      .select({ reference: orders.reference })
      .from(orders)
      .innerJoin(mailLog, eq(mailLog.key, sql`'order:' || ${orders.id}::text`))
      .where(and(eq(orders.status, "paid"), gte(orders.paidAt, since(DAYS.order)), notGone))
      .orderBy(desc(orders.paidAt)),
    db
      .select({ id: withdrawals.id })
      .from(withdrawals)
      .innerJoin(mailLog, withdrawalLetterLog)
      .where(and(gte(withdrawals.createdAt, since(DAYS.withdrawal)), letterLost(withdrawals.confirmedAt)))
      .orderBy(desc(withdrawals.createdAt)),
  ]);
  return { orders: bought.map((o) => o.reference), withdrawals: left.length };
}
