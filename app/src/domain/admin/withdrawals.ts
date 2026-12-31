import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { giftCards, mailLog, orders, packs, presents, withdrawals } from "@/db/schema";
import { refundBy, type RightKind, type Withdrawal } from "@/domain/withdrawals";
import { pg } from "./db";
import { cleanText, fail, type FormResult } from "./form";
import { letterLost, withdrawalLetterLog } from "./letters";

// Taganemised (docs/design/admin.md 6.14): the buyers' "Taganen lepingust" statements, what the shop knows about each,
// and when the owner is done with one. The money goes back by her own hand, in the payment provider's own page; marking
// the order refunded closes the statement too (domain/admin/orders.ts).

export type WithdrawalView = "new" | "done" | "all";
export const isWithdrawalView = (v: unknown): v is WithdrawalView => v === "new" || v === "done" || v === "all";

export const WITHDRAWALS_SHOWN = 100;

/** New ones oldest first, because their money is due first; the rest newest first. */
export async function listWithdrawals(db: Q, view: WithdrawalView = "new") {
  const rows = await pg(db)
    .select({
      withdrawal: withdrawals,
      order: { id: orders.id, reference: orders.reference, email: orders.email, kind: orders.kind, status: orders.status, paidAt: orders.paidAt, amountCents: orders.amountCents, giftCardCents: orders.giftCardCents },
      packTitle: packs.title,
      card: { amountCents: giftCards.amountCents, balanceCents: giftCards.balanceCents },
      present: { openedAt: presents.openedAt },
      letterLost: letterLost(withdrawals.confirmedAt),
    })
    .from(withdrawals)
    .leftJoin(orders, eq(withdrawals.orderId, orders.id))
    .leftJoin(packs, eq(orders.packId, packs.id))
    .leftJoin(giftCards, and(eq(giftCards.orderId, orders.id), eq(orders.kind, "gift_card")))
    .leftJoin(presents, eq(presents.orderId, orders.id))
    .leftJoin(mailLog, withdrawalLetterLog)
    .where(view === "new" ? isNull(withdrawals.handledAt) : view === "done" ? isNotNull(withdrawals.handledAt) : undefined)
    .orderBy(view === "new" ? asc(withdrawals.createdAt) : desc(withdrawals.createdAt), withdrawals.id)
    .limit(WITHDRAWALS_SHOWN + 1);
  return { rows: rows.slice(0, WITHDRAWALS_SHOWN), more: rows.length > WITHDRAWALS_SHOWN };
}

export async function withdrawalCounts(db: Q): Promise<Record<WithdrawalView, number>> {
  const [r] = await db.select({ all: sql<number>`count(*)::int`, done: sql<number>`count(${withdrawals.handledAt})::int` }).from(withdrawals);
  return { new: r.all - r.done, done: r.done, all: r.all };
}

/** What may still be owed: the right was there, or no order was found, so nobody knows that it was not. */
const OWED: readonly RightKind[] = ["yes", "unknown"];

/** The last day to give the money back; null when it is back already, or there was no right to it. */
export function moneyDue(w: Pick<Withdrawal, "right" | "createdAt">, orderStatus: string | null): Date | null {
  return OWED.includes(w.right) && orderStatus !== "refunded" ? refundBy(w.createdAt) : null;
}

/** For Ülevaade and the menu: how many wait, and the first day some money is due. */
export async function waitingWithdrawals(db: Q): Promise<{ count: number; due: Date | null }> {
  const [r] = await db
    .select({ count: sql<number>`count(*)::int`, first: sql<string | null>`min(${withdrawals.createdAt}) filter (where ${withdrawals.right} in ('yes', 'unknown') and ${orders.status} is distinct from 'refunded')` })
    .from(withdrawals)
    .leftJoin(orders, eq(withdrawals.orderId, orders.id))
    .where(isNull(withdrawals.handledAt));
  return { count: r.count, due: r.first ? refundBy(new Date(r.first)) : null };
}

const NOTE_MAX = 300;

export async function saveWithdrawalNote(db: Q, id: string, input: Record<string, unknown>): Promise<FormResult> {
  const note = cleanText(input.note);
  if (note.length > NOTE_MAX) return fail({ note: `Kuni ${NOTE_MAX} märki.` });
  const [row] = await pg(db)
    .update(withdrawals)
    .set({ note: note || null })
    .where(eq(withdrawals.id, id))
    .returning({ id: withdrawals.id });
  return row ? { ok: true, value: undefined } : fail({ _: "Avaldust ei leitud." });
}

/** "Märgi lahendatuks" and back. Nothing else changes: not the order, not the money. */
export async function markWithdrawal(db: Q, id: string, done: boolean, now = new Date()): Promise<FormResult> {
  const [row] = await pg(db)
    .update(withdrawals)
    .set({ handledAt: done ? now : null })
    .where(eq(withdrawals.id, id))
    .returning({ id: withdrawals.id });
  return row ? { ok: true, value: undefined, message: done ? "Märgitud lahendatuks." : "Avaldus on jälle uute all." } : fail({ _: "Avaldust ei leitud." });
}
