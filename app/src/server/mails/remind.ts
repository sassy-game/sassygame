import { and, eq } from "drizzle-orm";
import type { Q } from "@/db/client";
import { packs } from "@/db/schema";
import { bundleOffer, bundleTotals, resolvePicks } from "@/domain/bundle";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import { loadMailSettings } from "@/domain/mails";
import { isBundleOrder, quote } from "@/domain/orders";
import { ownedPackIds } from "@/domain/packs";
import { dueFirst, dueSecond, loadReminderSettings, personalCode, type Reminded, type ReminderKind, type ReminderSettings } from "@/domain/reminders";
import type { Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { serverEnv } from "../env";
import { reminderLetter, type ReminderForLetter } from "./letters";
import { addressed, context, letterPacks, localeOf, MAX_ATTEMPTS, sendOnce, type Send } from "./send";

// The reminders about unfinished purchases (domain/reminders.ts says who gets one), sent by the evening run. Everything
// is looked up again before a letter is made: what is for sale, what it costs, and that the person does not have it yet.

/** One run sends at most this many of each; the day's share for offers usually ends it sooner. */
const PER_RUN = 200;

/**
 * What a mail program needs for its own "unsubscribe" button (RFC 8058): it posts to this address by itself, so the
 * address stops the offers at once, with no page in between.
 */
export const stopHeaders = (site: string, token: string): Record<string, string> => ({
  "List-Unsubscribe": `<${site}/api/mail/stop?t=${token}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});

type Offer = Omit<ReminderForLetter, "stopHref">;

/** One pack: still for sale and not theirs; at today's price, with the discount code they had used if it still works. */
async function packOffer(db: Q, { order, person }: Reminded, locale: Locale, conf: ReminderSettings["remind2"] | null, now: Date): Promise<Offer | null> {
  const [pack] = await db.select().from(packs).where(and(eq(packs.id, order.packId!), eq(packs.status, "published"))).limit(1);
  if (!pack || pack.priceCents <= 0 || (await ownedPackIds(db, person.id)).has(pack.id)) return null;
  const item = { priceCents: pack.priceCents, packIds: [pack.id], userId: person.id };
  const personal = conf ? await personalCode(db, { userId: person.id, packId: pack.id, percent: conf.percent, validDays: conf.validDays }, now) : null;
  const code = personal ? personal.code : order.discountCode;
  const q = code ? await quote(db, item, { code }, now) : null;
  const counts = q?.ok ? q.code : null;
  // the second letter is about its code: without it there is nothing to say (used already, say)
  if (personal && !counts) return null;
  return {
    packs: [pack],
    path: routes.checkout(locale, pack.slug, counts ?? undefined),
    cents: q?.ok ? q.toPayCents : pack.priceCents,
    ...(personal?.endsAt ? { offer: { code: personal.code, percent: personal.percentOff!, fullCents: pack.priceCents, endsAt: personal.endsAt } } : {}),
  };
}

/** The bundle: its three can still be picked by this person, at today's bundle price. */
async function bundleOfferOf(db: Q, { order, person }: Reminded, locale: Locale): Promise<Offer | null> {
  const [offer, list] = await Promise.all([bundleOffer(db, person.id), letterPacks(db, order)]);
  const picked = resolvePicks(offer, list.map((p) => p.slug));
  if (!picked) return null;
  return {
    packs: list,
    path: routes.bundleCheckout(locale, Object.fromEntries(picked.map((p) => [WORLD_OF_KIND[p.kind], p.slug]))),
    cents: bundleTotals(offer.settings.priceCents, picked).priceCents,
  };
}

async function sendReminder(db: Q, kind: ReminderKind, due: Reminded, conf: ReminderSettings["remind2"] | null, send: Send | undefined, now: Date) {
  const { order, person } = due;
  const locale = localeOf(person.locale);
  return sendOnce(db, { key: `${kind}:${order.id}`, kind, share: "offer", send, now }, async () => {
    const offer = isBundleOrder(order) ? await bundleOfferOf(db, due, locale) : await packOffer(db, due, locale, conf, now);
    if (!offer) return null;
    const settings = await loadMailSettings(db);
    const ctx = context(settings);
    const letter = reminderLetter(ctx, locale, { ...offer, stopHref: ctx.site + routes.offers(locale, person.mailToken) });
    return { ...addressed(person.email, letter, settings), headers: stopHeaders(serverEnv().SITE_URL, person.mailToken) };
  });
}

/** The evening run: today's first and second reminders. Stops when the day's share for offers is used up. */
export async function sendReminders(db: Q, send?: Send, now = new Date()): Promise<{ first: number; second: number }> {
  const { remind1, remind2 } = await loadReminderSettings(db);
  const limits = { attempts: MAX_ATTEMPTS, limit: PER_RUN };
  const out = { first: 0, second: 0 };
  // the second ones first: their day is nearer its end
  const second = remind1.on && remind2.on ? await dueSecond(db, remind2.days, limits, now) : [];
  for (const due of second) {
    const r = await sendReminder(db, "remind2", due, remind2, send, now);
    if (r === "held") return out;
    if (r === "sent") out.second += 1;
  }
  const first = remind1.on ? await dueFirst(db, remind1.days, limits, now) : [];
  for (const due of first) {
    const r = await sendReminder(db, "remind1", due, null, send, now);
    if (r === "held") return out;
    if (r === "sent") out.first += 1;
  }
  return out;
}
