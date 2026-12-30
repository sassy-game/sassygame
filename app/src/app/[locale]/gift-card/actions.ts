"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { REF_COOKIE } from "@/domain/attribution";
import { loadGiftSettings, parseGiftForm } from "@/domain/gift-cards";
import { DEFAULT_REFERENCE_PREFIX, markUnpaid, placeGiftCardOrder, setProviderOrderId } from "@/domain/orders";
import { isLocale, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";
import { paymentProvider, referencePrefix } from "@/server/payments";
import { readMethod } from "@/server/payments/provider";
import { allow, clientIp } from "@/server/ratelimit";
import { currentUser } from "@/server/session";
import type { GiftState } from "./state";

/**
 * Buys a gift card. What was typed is checked first, then the buyer signs in if they have not (the form keeps itself in
 * the tab meanwhile), then the payment starts. The amount has to be one the store sells.
 */
export async function giftPayAction(locale: Locale, _prev: GiftState, formData: FormData): Promise<GiftState> {
  const failed = (error: GiftState["error"]): GiftState => ({ fields: [], error });
  if (!isLocale(locale)) return failed("server");
  let destination: string;
  try {
    const db = getDb();
    const { enabled, amounts } = await loadGiftSettings(db);
    if (!enabled) return failed("off");
    const typed = parseGiftForm(Object.fromEntries(formData), amounts);
    if (!typed.ok) return { fields: typed.fields, error: null };
    const user = await currentUser();
    if (!user) destination = routes.login(locale, routes.giftCard(locale));
    else {
      if (!(await allow(db, "checkoutIp", clientIp(await headers())))) return failed("rate");
      const provider = paymentProvider();
      if (!provider) return failed("notAvailable");
      const order = await placeGiftCardOrder(db, {
        user,
        gift: typed.gift,
        refSlug: (await cookies()).get(REF_COOKIE)?.value ?? null,
        provider: provider.name,
        locale,
        prefix: provider.referencePrefix ?? referencePrefix() ?? DEFAULT_REFERENCE_PREFIX,
      });
      try {
        const start = await provider.createPayment(order, readMethod(formData.get("method")));
        if (start.providerOrderId) await setProviderOrderId(db, order.id, start.providerOrderId);
        destination = start.redirectUrl;
      } catch (e) {
        logFailure("[gift-card] the payment could not be started", e);
        await markUnpaid(db, order.reference, "failed").catch(() => null);
        return failed("provider");
      }
    }
  } catch (e) {
    logFailure("[gift-card]", e);
    return failed("server");
  }
  redirect(destination);
}
