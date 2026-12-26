import { and, asc, eq, gt } from "drizzle-orm";
import type { Q } from "@/db/client";
import { packs } from "@/db/schema";
import { loadBundleSettings } from "@/domain/bundle";
import { WORLD_OF_KIND, WORLDS } from "@/domain/game-kinds";
import { giftExpiry, loadGiftSettings } from "@/domain/gift-cards";
import { loadMailSettings, textsForLetter, type MailKind, type MailTexts } from "@/domain/mails";
import { discountCents } from "@/domain/discounts";
import { codeEnd, loadReminderSettings } from "@/domain/reminders";
import type { Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { serverEnv } from "../env";
import type { Letter } from "./layout";
import { giftBoughtLetter, giftLetter, loginLetter, orderLetter, presentBoughtLetter, presentLetter, reminderLetter, type LetterPack } from "./letters";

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

  if ((kind === "present" || kind === "presentBought") && store[0]) {
    const present = { token: "NAIDIS", recipientEmail: SAMPLE_TO[locale], senderName: "Mark", message: SAMPLE_MESSAGE[locale], sendAt: null, expiresAt: giftExpiry(now) };
    const given = [store[0]];
    return kind === "present"
      ? presentLetter(ctx, locale, { present, packs: given })
      : presentBoughtLetter(ctx, locale, { order: sampleOrder(store[0].priceCents, now), present, packs: given, bundleTitle: null });
  }

  if ((kind === "remind1" || kind === "remind2") && store[0]) {
    const pack = store[0];
    const { remind2 } = await loadReminderSettings(db);
    const off = kind === "remind2" ? discountCents(pack.priceCents, { percentOff: remind2.percent, amountOffCents: null }) : 0;
    return reminderLetter(ctx, locale, {
      packs: [pack],
      path: routes.pack(locale, pack.slug),
      cents: pack.priceCents - off,
      stopHref: ctx.site + routes.offers(locale),
      ...(kind === "remind2" ? { offer: { code: "TULE-NÄIDIS", percent: remind2.percent, fullCents: pack.priceCents, endsAt: codeEnd(now, remind2.validDays) } } : {}),
    });
  }

  const three = WORLDS.flatMap((w) => store.find((p) => WORLD_OF_KIND[p.kind] === w) ?? []);
  const list: LetterPack[] = kind === "bundle" ? three : store.slice(0, 1);
  const price = kind === "bundle" ? bundle.priceCents : (store[0]?.priceCents ?? 690);
  return orderLetter(ctx, locale, { order: sampleOrder(price, now), packs: list, bundleTitle: kind === "bundle" ? bundle.title : null });
}
