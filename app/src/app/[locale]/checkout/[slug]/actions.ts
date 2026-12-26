"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { REF_COOKIE } from "@/domain/attribution";
import { DEFAULT_REFERENCE_PREFIX, FREE_PROVIDER, markUnpaid, placeOrder, quote, setProviderOrderId } from "@/domain/orders";
import { getPackBySlug } from "@/domain/packs";
import { isLocale, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";
import { letterAfterPaid } from "@/server/mails/after-paid";
import { paymentProvider, referencePrefix } from "@/server/payments";
import { allow, clientIp } from "@/server/ratelimit";
import { currentUser } from "@/server/session";
import type { CheckoutState } from "./state";

/**
 * The checkout form: intent "check" applies a discount code (rate limited per address), intent "pay" starts the purchase (rate
 * limited too). Every amount is computed here from the pack row and the code row; the form only sends the code as typed.
 */
export async function checkoutAction(locale: Locale, slug: string, prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  if (!isLocale(locale) || typeof slug !== "string") return { ...prev, error: "server" };
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.checkout(locale, slug)));
  const db = getDb();
  const pack = await getPackBySlug(db, slug);
  if (!pack) redirect(routes.store(locale));

  const typed = String(formData.get("code") ?? "").slice(0, 60);
  const plain = { code: typed, applied: null, priceCents: pack.priceCents, discountCents: 0, totalCents: pack.priceCents };
  const ip = clientIp(await headers());
  let destination: string | null = null;

  try {
    if (formData.get("intent") !== "pay") {
      if (!(await allow(db, "codeCheckIp", ip))) return { ...prev, code: typed, error: "rate" };
      const q = await quote(db, pack, typed);
      if (!q.ok) return { ...plain, error: q.problem };
      return { code: typed, applied: q.code, priceCents: q.priceCents, discountCents: q.discountCents, totalCents: q.totalCents, error: null };
    }

    if (!(await allow(db, "checkoutIp", ip))) return { ...prev, code: typed, error: "rate" };
    const q = await quote(db, pack, typed);
    if (!q.ok) return { ...plain, error: q.problem };
    // the law's tick: a pack that costs money opens right away only when the buyer asks for it
    const now = formData.get("now") === "on";
    if (pack.priceCents > 0 && !now) {
      return { code: typed, applied: q.code, priceCents: q.priceCents, discountCents: q.discountCents, totalCents: q.totalCents, error: "consent" };
    }
    const provider = paymentProvider();
    if (q.totalCents > 0 && !provider) return { ...prev, code: typed, error: "notAvailable" };

    const result = await placeOrder(db, {
      user,
      pack,
      codeInput: typed,
      refSlug: (await cookies()).get(REF_COOKIE)?.value ?? null,
      immediateAccess: now,
      provider: provider?.name ?? FREE_PROVIDER,
      locale,
      prefix: provider?.referencePrefix ?? referencePrefix() ?? DEFAULT_REFERENCE_PREFIX,
    });

    if (result.kind === "code") return { ...plain, error: result.problem };
    if (result.kind === "owned") destination = routes.pack(locale, pack.slug);
    else if (result.kind === "granted") {
      if (result.order) letterAfterPaid(result.order);
      destination = result.order ? `${routes.checkoutReturn(locale)}?ref=${encodeURIComponent(result.order.reference)}` : routes.pack(locale, pack.slug);
    } else {
      try {
        const start = await provider!.createPayment(result.order);
        if (start.providerOrderId) await setProviderOrderId(db, result.order.id, start.providerOrderId);
        destination = start.redirectUrl;
      } catch (e) {
        logFailure("[checkout] the payment could not be started", e);
        await markUnpaid(db, result.order.reference, "failed").catch(() => null);
        return { ...prev, code: typed, error: "provider" };
      }
    }
  } catch (e) {
    logFailure("[checkout]", e);
    return { ...prev, code: typed, error: "server" };
  }
  if (!destination) return { ...prev, code: typed, error: "server" };
  redirect(destination);
}
