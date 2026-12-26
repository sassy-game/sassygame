"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { REF_COOKIE } from "@/domain/attribution";
import { bundleOffer, resolvePicks } from "@/domain/bundle";
import { DEFAULT_REFERENCE_PREFIX, markUnpaid, placeBundleOrder, setProviderOrderId } from "@/domain/orders";
import { isLocale, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";
import { paymentProvider, referencePrefix } from "@/server/payments";
import { allow, clientIp } from "@/server/ratelimit";
import { currentUser } from "@/server/session";
import type { BundlePayState } from "./state";

/**
 * Pays for the bundle: the three picks are checked again against the offer (published, paid, not left out, not owned),
 * the price is the bundle's (or the three packs' own sum when that is lower), and no discount code applies.
 */
export async function bundlePayAction(locale: Locale, slugs: string[], _prev: BundlePayState, formData: FormData): Promise<BundlePayState> {
  if (!isLocale(locale) || !Array.isArray(slugs)) return { error: "server" };
  const back = routes.bundleCheckout(locale);
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, back));
  const db = getDb();
  let destination: string | null = null;

  try {
    if (!(await allow(db, "checkoutIp", clientIp(await headers())))) return { error: "rate" };
    const offer = await bundleOffer(db, user.id);
    const packs = resolvePicks(offer, slugs.map(String));
    if (!packs) destination = routes.bundle(locale);
    else {
      if (formData.get("now") !== "on") return { error: "consent" };
      const provider = paymentProvider();
      if (!provider) return { error: "notAvailable" };
      const result = await placeBundleOrder(db, {
        user,
        packs,
        bundlePriceCents: offer.settings.priceCents,
        refSlug: (await cookies()).get(REF_COOKIE)?.value ?? null,
        immediateAccess: true,
        provider: provider.name,
        locale,
        prefix: provider.referencePrefix ?? referencePrefix() ?? DEFAULT_REFERENCE_PREFIX,
      });
      if (result.kind === "owned") destination = routes.bundle(locale);
      else {
        try {
          const start = await provider.createPayment(result.order);
          if (start.providerOrderId) await setProviderOrderId(db, result.order.id, start.providerOrderId);
          destination = start.redirectUrl;
        } catch (e) {
          logFailure("[checkout] the bundle payment could not be started", e);
          await markUnpaid(db, result.order.reference, "failed").catch(() => null);
          return { error: "provider" };
        }
      }
    }
  } catch (e) {
    logFailure("[checkout] bundle", e);
    return { error: "server" };
  }
  if (!destination) return { error: "server" };
  redirect(destination);
}
