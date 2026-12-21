"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { isLocale, LOCALE_COOKIE, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";
import { currentUser, SESSION_COOKIE } from "@/server/session";
import type { DeleteState } from "./state";

/** Saves the language preference (users.locale: e-mails) and remembers it for the site (the cookie src/proxy.ts reads). */
export async function saveLanguage(formData: FormData): Promise<void> {
  const next = formData.get("locale");
  if (!isLocale(next)) return;
  const user = await currentUser();
  if (!user) redirect(routes.login(next, routes.account(next)));
  await getDb().update(users).set({ locale: next }).where(eq(users.id, user.id));
  (await cookies()).set(LOCALE_COOKIE, next, { path: "/", maxAge: 365 * 86_400, sameSite: "lax" });
  redirect(`${routes.account(next)}?saved=1`);
}

/**
 * The offers and news switch (Maria, 20.12): on records when the person asked for them, off forgets it. Saves itself;
 * false when it could not be saved (the switch then goes back).
 */
export async function saveOffers(on: boolean): Promise<boolean> {
  if (typeof on !== "boolean") return false;
  const user = await currentUser();
  if (!user) return false;
  try {
    await getDb()
      .update(users)
      .set({ offersConsentAt: on ? (user.offersConsentAt ?? new Date()) : null })
      .where(eq(users.id, user.id));
    return true;
  } catch (e) {
    logFailure("[account] the offers choice could not be saved", e);
    return false;
  }
}

/**
 * Deletes the signed-in account once the confirmation box is ticked. The user row goes; its sessions, entitlements, favourites and
 * plays go with it (on delete cascade); its orders stay for the books with their e-mail, and user_id set to null. Then the session
 * cookie is cleared and the person lands on the home page.
 */
export async function deleteAccount(locale: Locale, _prev: DeleteState, formData: FormData): Promise<DeleteState> {
  if (!isLocale(locale)) return { error: "server" };
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.account(locale)));
  if (formData.get("confirm") !== "yes") return { error: "check" };
  try {
    await getDb().delete(users).where(eq(users.id, user.id));
  } catch (e) {
    logFailure("[account] the account could not be deleted", e);
    return { error: "server" };
  }
  (await cookies()).set(SESSION_COOKIE, "", { path: "/", maxAge: 0, httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" });
  redirect(routes.home(locale));
}
