import { and, asc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Q } from "@/db/client";
import { giftCards, mailLog, orders, presents } from "@/db/schema";
import { MAIL_ATTEMPTS } from "@/domain/mails";

// Letters that never reached the person they are for: a gift card's or a present's, tried as often as any letter is. The
// morning run leaves them alone after that, so somebody has to look at the address and send them again.

/** True beside `mail_log` joined by the letter's key: it gave up, and nothing has gone out since. */
export const letterLost = (sentAt: AnyPgColumn) =>
  sql<boolean>`coalesce(${sentAt} is null and ${mailLog.status} in ('failed', 'sending') and ${mailLog.attempts} >= ${MAIL_ATTEMPTS}, false)`;

export const giftLetterLog = eq(mailLog.key, sql`'gift:' || ${giftCards.id}::text`);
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
