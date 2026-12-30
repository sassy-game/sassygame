"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { REF_COOKIE } from "@/domain/attribution";
import { DEFAULT_REFERENCE_PREFIX, FREE_PROVIDER, markUnpaid, placeOrder, setProviderOrderId } from "@/domain/orders";
import { getPackBySlug } from "@/domain/packs";
import { isLocale, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";
import { letterAfterPaid } from "@/server/mails/after-paid";
import { paymentProvider, referencePrefix } from "@/server/payments";
import { readMethod } from "@/server/payments/provider";
import { allow, clientIp } from "@/server/ratelimit";
import { currentUser } from "@/server/session";
import { readCheckout } from "../read-form";
import { plainCheckout, type CheckoutState } from "../state";

/**
 * The checkout form: intent "pay" starts the purchase, any other one works out the totals again (a code or a gift card
 * typed or taken away). Both are rate limited per address. Every amount is computed here from the pack, the code and the
 * card in the database; the form only sends what was typed.
 */
export async function checkoutAction(locale: Locale, slug: string, prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  if (!isLocale(locale) || typeof slug !== "string") return { ...prev, error: "server" };
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.checkout(locale, slug)));
  const db = getDb();
  const pack = await getPackBySlug(db, slug);
  if (!pack) redirect(routes.store(locale));

  const typed = String(formData.get("typed") ?? "").slice(0, 60);
  const paying = formData.get("intent") === "pay";
  let destination: string | null = null;

  try {
    if (!(await allow(db, paying ? "checkoutIp" : "codeCheckIp", clientIp(await headers())))) return { ...prev, typed, error: "rate" };
    const state = await readCheckout(db, { priceCents: pack.priceCents, packIds: [pack.id], userId: user.id }, formData, { codes: true });
    if (!paying || state.error) return state;
    // the law's tick: a pack that costs money opens right away only when the buyer asks for it
    const now = formData.get("now") === "on";
    if (pack.priceCents > 0 && !now) return { ...state, error: "consent" };
    // never more than the button said (the price changed, or the card was spent elsewhere meanwhile)
    if (state.toPayCents > prev.toPayCents) return { ...state, error: "changed" };
    const provider = paymentProvider();
    if (state.toPayCents > 0 && !provider) return { ...state, error: "notAvailable" };

    const result = await placeOrder(db, {
      user,
      pack,
      codeInput: state.code,
      cardInput: state.card?.code,
      refSlug: (await cookies()).get(REF_COOKIE)?.value ?? null,
      immediateAccess: now,
      provider: provider?.name ?? FREE_PROVIDER,
      locale,
      prefix: provider?.referencePrefix ?? referencePrefix() ?? DEFAULT_REFERENCE_PREFIX,
    });

    if (result.kind === "code") return { ...plainCheckout(pack.priceCents), error: result.problem };
    if (result.kind === "owned") destination = routes.pack(locale, pack.slug);
    else if (result.kind === "granted") {
      if (result.order) letterAfterPaid(result.order);
      destination = result.order ? `${routes.checkoutReturn(locale)}?ref=${encodeURIComponent(result.order.reference)}` : routes.pack(locale, pack.slug);
    } else {
      try {
        const start = await provider!.createPayment(result.order, readMethod(formData.get("method")));
        if (start.providerOrderId) await setProviderOrderId(db, result.order.id, start.providerOrderId);
        destination = start.redirectUrl;
      } catch (e) {
        logFailure("[checkout] the payment could not be started", e);
        await markUnpaid(db, result.order.reference, "failed").catch(() => null);
        return { ...state, error: "provider" };
      }
    }
  } catch (e) {
    logFailure("[checkout]", e);
    return { ...prev, typed, error: "server" };
  }
  if (!destination) return { ...prev, typed, error: "server" };
  redirect(destination);
}
