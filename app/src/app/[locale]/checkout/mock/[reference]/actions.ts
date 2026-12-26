"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { markUnpaid, orderByReference } from "@/domain/orders";
import { isLocale, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { letterAfterPaid } from "@/server/mails/after-paid";
import { paymentProvider } from "@/server/payments";
import { settle } from "@/server/payments/settle";
import { currentUser } from "@/server/session";

/**
 * The test page's two buttons (PAYMENT_PROVIDER=mock only): "pay" settles the order as paid through the same door as a real
 * provider's notification (settle.ts: the stored amount, idempotent, grants the pack); "cancel" cancels a pending order. Only the
 * order's owner can do either.
 */
export async function settleMock(locale: Locale, reference: string, formData: FormData): Promise<void> {
  if (!isLocale(locale) || typeof reference !== "string") return;
  const provider = paymentProvider();
  if (provider?.name !== "mock") return;
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.checkoutMock(locale, reference)));
  const db = getDb();
  const order = await orderByReference(db, reference);
  if (!order || order.userId !== user.id || order.provider !== "mock") return;
  if (formData.get("outcome") === "pay") {
    const r = await settle(db, provider, { reference, status: "paid", amountCents: order.amountCents, currency: "EUR", providerOrderId: null });
    if (r.kind === "done" && r.outcome === "paid") letterAfterPaid(r.order);
  } else {
    await markUnpaid(db, reference, "cancelled");
  }
  redirect(`${routes.checkoutReturn(locale)}?ref=${encodeURIComponent(reference)}`);
}
