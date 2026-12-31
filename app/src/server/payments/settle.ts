import type { Q } from "@/db/client";
import { refundOrder } from "@/domain/admin/orders";
import { closeReversed, isReference, markPaid, markUnpaid, orderByReference, type Order } from "@/domain/orders";
import { logNote } from "../log";
import type { PaymentEvent, PaymentProvider } from "./provider";

// Applies a verified PaymentEvent to its order: the one door of the webhook and the return page. Paid: markPaid (the amount and
// currency must be the stored order's exactly; idempotent, grants the pack in the same transaction, unless the gift card that
// was to pay a part no longer can). Failed: a pending order fails. Reversed (the bank refused it after all, or the money was
// refunded in Montonio): a paid order is marked refunded with everything that takes back, as the admin's own button does; one not paid
// here yet is closed the same way, so that no "paid" notice that comes later opens it.
// Pending: nothing. An event for a reference of another environment, an unknown order, an order of another provider, or another
// provider order id than the one recorded changes nothing. Logs carry the order id only: no address, no token.

export type Outcome = "paid" | "short" | "already" | "mismatch" | "refused" | "failed" | "reversed" | "pending" | "ignored";
export type SettleResult = { kind: "unknown" } | { kind: "done"; order: Order; outcome: Outcome };

export async function settle(db: Q, provider: PaymentProvider, event: PaymentEvent, now = new Date()): Promise<SettleResult> {
  if (!isReference(event.reference, provider.referencePrefix)) {
    logNote("[payments] an event for a reference of another environment: nothing to settle");
    return { kind: "unknown" };
  }
  const order = await orderByReference(db, event.reference);
  if (!order) {
    logNote("[payments] an event for an unknown reference: nothing to settle");
    return { kind: "unknown" };
  }
  if (order.provider !== provider.name || (order.providerOrderId && event.providerOrderId && order.providerOrderId !== event.providerOrderId)) {
    logNote(`[payments] order ${order.id}: an event that is not this order's payment; nothing changes`);
    return { kind: "done", order, outcome: "ignored" };
  }
  if (event.status === "paid") {
    const result = await markPaid(db, order.reference, { amountCents: event.amountCents, currency: event.currency }, now);
    if (result.kind === "unknown") return { kind: "unknown" };
    if (result.kind === "mismatch") logNote(`[payments] order ${order.id}: paid with another amount or currency; NOT granted, check it by hand`);
    if (result.kind === "short") logNote(`[payments] order ${order.id}: paid, but its gift card was spent meanwhile; NOT granted, check it by hand`);
    if (result.kind === "refused") logNote(`[payments] order ${order.id}: a payment for a ${result.order.status} order; nothing changes`);
    return { kind: "done", order: result.order, outcome: result.kind };
  }
  if (event.status === "reversed") {
    const closed = await closeReversed(db, order.id, now);
    if (closed) return { kind: "done", order: closed, outcome: "failed" };
    // paid (perhaps only just now), or refunded already
    const r = await refundOrder(db, order.id, now);
    logNote(`[payments] order ${order.id}: the money went back; ${r.ok ? "marked refunded" : "nothing changes"}`);
    return { kind: "done", order: (await orderByReference(db, order.reference)) ?? order, outcome: r.ok ? "reversed" : "ignored" };
  }
  if (event.status === "failed") {
    const row = await markUnpaid(db, order.reference, "failed", now);
    return { kind: "done", order: row ?? order, outcome: "failed" };
  }
  return { kind: "done", order, outcome: "pending" };
}
