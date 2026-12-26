"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { openPresent } from "@/domain/presents";
import { isLocale, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";
import { sendGiftMail } from "@/server/mails/send";
import { currentUser } from "@/server/session";

/**
 * "Accept the gift". Signed out, it asks to sign in first and comes back to finish by itself. Whatever happened, the
 * present's page then says it: opened, theirs, or somebody else was faster.
 */
export async function acceptPresentAction(locale: Locale, token: string): Promise<{ error: boolean }> {
  if (!isLocale(locale) || typeof token !== "string") return { error: true };
  let signedIn = false;
  try {
    const user = await currentUser();
    if (user) {
      signedIn = true;
      const db = getDb();
      const opened = await openPresent(db, token, { id: user.id, email: user.email }, locale);
      const card = opened.kind === "done" ? opened.card : null;
      // the page shows the card's code too, so nobody waits for its letter
      if (card) after(() => sendGiftMail(getDb(), card.id).then(() => undefined));
    }
  } catch (e) {
    logFailure("[present] could not be opened", e);
    return { error: true };
  }
  redirect(signedIn ? routes.present(locale, token) : routes.login(locale, routes.present(locale, token, true)));
}
