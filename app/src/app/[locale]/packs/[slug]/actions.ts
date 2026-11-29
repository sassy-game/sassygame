"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { favourites } from "@/db/schema";
import { getPackBySlug } from "@/domain/packs";
import { isLocale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";

/** Saves a pack to favourites or removes it. Signed out: to the sign-in page, and back to the pack after. */
export async function toggleFavourite(formData: FormData): Promise<void> {
  const locale = formData.get("locale");
  const slug = formData.get("slug");
  if (!isLocale(locale) || typeof slug !== "string" || !slug || slug.length > 200) return;
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.pack(locale, slug)));
  const db = getDb();
  const pack = await getPackBySlug(db, slug);
  if (!pack) return;
  if (formData.get("on") === "1") {
    await db.insert(favourites).values({ userId: user.id, packId: pack.id }).onConflictDoNothing();
  } else {
    await db.delete(favourites).where(and(eq(favourites.userId, user.id), eq(favourites.packId, pack.id)));
  }
  refresh();
}
