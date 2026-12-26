import { and, asc, eq, gt } from "drizzle-orm";
import type { Q } from "@/db/client";
import { packs } from "@/db/schema";
import { loadBundleSettings } from "@/domain/bundle";
import { WORLD_OF_KIND, WORLDS } from "@/domain/game-kinds";
import { loadMailSettings, textsForLetter, type MailKind, type MailTexts } from "@/domain/mails";
import type { Locale } from "@/i18n/config";
import { serverEnv } from "../env";
import type { Letter } from "./layout";
import { loginLetter, orderLetter, type LetterPack } from "./letters";

/**
 * A letter as the admin shows it and sends it as a try: the owner's words (as typed, saved or not) around made-up facts
 * and the store's own packs.
 */
export async function sampleLetter(db: Q, kind: MailKind, locale: Locale, typed?: MailTexts, now = new Date()): Promise<Letter> {
  const [settings, bundle, store] = await Promise.all([
    loadMailSettings(db),
    loadBundleSettings(db),
    db
      .select({ slug: packs.slug, kind: packs.kind, title: packs.title, coverKey: packs.coverKey, priceCents: packs.priceCents })
      .from(packs)
      .where(and(eq(packs.status, "published"), gt(packs.priceCents, 0)))
      .orderBy(asc(packs.position)),
  ]);
  if (typed) settings.texts[kind] = textsForLetter(kind, typed);
  const ctx = { settings, site: serverEnv().SITE_URL };
  if (kind === "login") return loginLetter(ctx, locale, { code: "482915", link: ctx.site });

  const three = WORLDS.flatMap((w) => store.find((p) => WORLD_OF_KIND[p.kind] === w) ?? []);
  const list: LetterPack[] = kind === "bundle" ? three : store.slice(0, 1);
  const price = kind === "bundle" ? bundle.priceCents : (store[0]?.priceCents ?? 690);
  const order = { reference: "SG-NAIDIS", priceCents: price, discountCents: 0, discountCode: null, amountCents: price, paidAt: now, createdAt: now, immediateAccessAt: now };
  return orderLetter(ctx, locale, { order, packs: list, bundleTitle: kind === "bundle" ? bundle.title : null });
}
