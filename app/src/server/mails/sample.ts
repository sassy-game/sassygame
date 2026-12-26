import { and, asc, eq, gt } from "drizzle-orm";
import type { Q } from "@/db/client";
import { packs } from "@/db/schema";
import { loadBundleSettings } from "@/domain/bundle";
import { WORLD_OF_KIND, WORLDS } from "@/domain/game-kinds";
import { giftExpiry, loadGiftSettings } from "@/domain/gift-cards";
import { loadMailSettings, textsForLetter, type MailKind, type MailTexts } from "@/domain/mails";
import type { Locale } from "@/i18n/config";
import { serverEnv } from "../env";
import type { Letter } from "./layout";
import { giftBoughtLetter, giftLetter, loginLetter, orderLetter, type LetterPack } from "./letters";

const SAMPLE_TO: Record<Locale, string> = { et: "saaja@example.com", en: "friend@example.com", ru: "drug@example.com" };
const SAMPLE_MESSAGE: Record<Locale, string> = {
  et: "Reedel on lapsed vanaema juures.",
  en: "The kids are at grandma's on Friday.",
  ru: "В пятницу дети у бабушки.",
};
const sampleOrder = (cents: number, now: Date) => ({
  reference: "SG-NAIDIS",
  priceCents: cents,
  discountCents: 0,
  discountCode: null,
  giftCardCents: 0,
  amountCents: cents,
  paidAt: now,
  createdAt: now,
  immediateAccessAt: now,
});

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

  if (kind === "gift" || kind === "giftBought") {
    const { amounts } = await loadGiftSettings(db);
    const amountCents = amounts[Math.floor(amounts.length / 2)];
    const card = { code: "SG-NÄIDIS", amountCents, recipientEmail: SAMPLE_TO[locale], senderName: "Mark", message: SAMPLE_MESSAGE[locale], sendAt: null, expiresAt: giftExpiry(now) };
    return kind === "gift" ? giftLetter(ctx, locale, card) : giftBoughtLetter(ctx, locale, { order: sampleOrder(amountCents, now), card });
  }

  const three = WORLDS.flatMap((w) => store.find((p) => WORLD_OF_KIND[p.kind] === w) ?? []);
  const list: LetterPack[] = kind === "bundle" ? three : store.slice(0, 1);
  const price = kind === "bundle" ? bundle.priceCents : (store[0]?.priceCents ?? 690);
  return orderLetter(ctx, locale, { order: sampleOrder(price, now), packs: list, bundleTitle: kind === "bundle" ? bundle.title : null });
}
