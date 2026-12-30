"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, type Q } from "@/db/client";
import { REF_COOKIE } from "@/domain/attribution";
import { bundleOffer, bundleTotals, resolvePicks } from "@/domain/bundle";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import { DEFAULT_REFERENCE_PREFIX, markUnpaid, placePresentOrder, setProviderOrderId } from "@/domain/orders";
import { getPackBySlug, type Pack } from "@/domain/packs";
import { parsePresentForm } from "@/domain/presents";
import { isLocale, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";
import { paymentProvider, referencePrefix } from "@/server/payments";
import { readMethod } from "@/server/payments/provider";
import { allow, clientIp } from "@/server/ratelimit";
import { currentUser } from "@/server/session";
import type { PresentItem, PresentState } from "./state";

/** What is for sale of what was asked for, its price now, and the form's own address; null when it is not for sale. */
async function forSale(db: Q, locale: Locale, item: PresentItem): Promise<{ packs: Pack[]; priceCents: number; here: string } | null> {
  if ("slug" in item) {
    const pack = typeof item.slug === "string" ? await getPackBySlug(db, item.slug) : null;
    return pack && pack.priceCents > 0 ? { packs: [pack], priceCents: pack.priceCents, here: routes.givePack(locale, pack.slug) } : null;
  }
  // nobody's own packs count: the giver may well give what they have themselves
  const offer = await bundleOffer(db, null);
  const packs = resolvePicks(offer, Object.values(item.picks ?? {}).map(String));
  if (!packs) return null;
  const picks = Object.fromEntries(packs.map((p) => [WORLD_OF_KIND[p.kind], p.slug]));
  return { packs, priceCents: bundleTotals(offer.settings.priceCents, packs).priceCents, here: routes.giveBundle(locale, picks) };
}

/**
 * Buys a present. What was typed is checked first, then the buyer signs in if they have not (the form keeps itself in the
 * tab meanwhile), then the payment starts. The price is the database's, and never more than the button said.
 */
export async function presentPayAction(locale: Locale, item: PresentItem, prev: PresentState, formData: FormData): Promise<PresentState> {
  const shown = Number(formData.get("price")) || 0;
  const failed = (error: PresentState["error"], priceCents = shown): PresentState => ({ fields: [], error, priceCents });
  if (!isLocale(locale) || !item || typeof item !== "object") return failed("server");
  let destination: string;
  try {
    const db = getDb();
    const sale = await forSale(db, locale, item);
    if (!sale) return failed("gone");
    const typed = parsePresentForm(Object.fromEntries(formData));
    if (!typed.ok) return { fields: typed.fields, error: null, priceCents: shown };
    if (sale.priceCents > shown) return failed("changed", sale.priceCents);
    const user = await currentUser();
    if (!user) destination = routes.login(locale, sale.here);
    else {
      if (!(await allow(db, "checkoutIp", clientIp(await headers())))) return failed("rate");
      const provider = paymentProvider();
      if (!provider) return failed("notAvailable");
      const order = await placePresentOrder(db, {
        user,
        packs: sale.packs,
        priceCents: sale.priceCents,
        present: typed.present,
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
        logFailure("[present] the payment could not be started", e);
        await markUnpaid(db, order.reference, "failed").catch(() => null);
        return failed("provider");
      }
    }
  } catch (e) {
    logFailure("[present]", e);
    return failed("server");
  }
  redirect(destination);
}
