"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { REF_COOKIE } from "@/domain/attribution";
import { bundleOffer, bundleTotals, resolvePicks } from "@/domain/bundle";
import { DEFAULT_REFERENCE_PREFIX, FREE_PROVIDER, markUnpaid, placeBundleOrder, setProviderOrderId } from "@/domain/orders";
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
 * The bundle's checkout: the three picks are checked again against the offer (published, paid, not left out, not owned),
 * the price is the bundle's (or the three packs' own sum when that is lower). No discount code applies; a gift card can
 * pay all of it or a part.
 */
export async function bundlePayAction(locale: Locale, slugs: string[], prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  if (!isLocale(locale) || !Array.isArray(slugs)) return { ...prev, error: "server" };
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.bundleCheckout(locale)));
  const db = getDb();
  const typed = String(formData.get("typed") ?? "").slice(0, 60);
  const paying = formData.get("intent") === "pay";
  let destination: string | null = null;

  try {
    if (!(await allow(db, paying ? "checkoutIp" : "codeCheckIp", clientIp(await headers())))) return { ...prev, typed, error: "rate" };
    const offer = await bundleOffer(db, user.id);
    const packs = resolvePicks(offer, slugs.map(String));
    if (!packs) destination = routes.bundle(locale);
    else {
      const { priceCents } = bundleTotals(offer.settings.priceCents, packs);
      const state = await readCheckout(db, { priceCents, packIds: packs.map((p) => p.id), userId: user.id }, formData, { codes: false });
      if (!paying || state.error) return state;
      if (formData.get("now") !== "on") return { ...state, error: "consent" };
      if (state.toPayCents > prev.toPayCents) return { ...state, error: "changed" };
      const provider = paymentProvider();
      if (state.toPayCents > 0 && !provider) return { ...state, error: "notAvailable" };
      const result = await placeBundleOrder(db, {
        user,
        packs,
        bundlePriceCents: offer.settings.priceCents,
        cardInput: state.card?.code,
        refSlug: (await cookies()).get(REF_COOKIE)?.value ?? null,
        immediateAccess: true,
        provider: provider?.name ?? FREE_PROVIDER,
        locale,
        prefix: provider?.referencePrefix ?? referencePrefix() ?? DEFAULT_REFERENCE_PREFIX,
      });
      if (result.kind === "code") return { ...plainCheckout(priceCents), error: result.problem };
      if (result.kind === "owned") destination = routes.bundle(locale);
      else if (result.kind === "granted") {
        letterAfterPaid(result.order);
        destination = `${routes.checkoutReturn(locale)}?ref=${encodeURIComponent(result.order.reference)}`;
      } else {
        try {
          const start = await provider!.createPayment(result.order, readMethod(formData.get("method")));
          if (start.providerOrderId) await setProviderOrderId(db, result.order.id, start.providerOrderId);
          destination = start.redirectUrl;
        } catch (e) {
          logFailure("[checkout] the bundle payment could not be started", e);
          await markUnpaid(db, result.order.reference, "failed").catch(() => null);
          return { ...state, error: "provider" };
        }
      }
    }
  } catch (e) {
    logFailure("[checkout] bundle", e);
    return { ...prev, typed, error: "server" };
  }
  if (!destination) return { ...prev, typed, error: "server" };
  redirect(destination);
}
