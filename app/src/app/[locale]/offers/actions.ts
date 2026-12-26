"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { setOffers } from "@/domain/offers";
import { isLocale, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";

/** Stops or restarts the offers of the person whose link this is (its token is all it takes), then shows what is so now. */
export async function offersAction(locale: Locale, token: string, on: boolean): Promise<void> {
  if (!isLocale(locale) || typeof token !== "string" || typeof on !== "boolean") return;
  let done = on ? "on" : "off";
  try {
    await setOffers(getDb(), token, on);
  } catch (e) {
    logFailure("[offers] the choice could not be saved", e);
    done = "error";
  }
  redirect(`${routes.offers(locale, token)}&done=${done}`);
}
