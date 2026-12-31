import { and, eq, gte, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { giftCards, giftCardUses, orderPacks, orders, settings } from "@/db/schema";
import { isLocale, type Locale } from "@/i18n/config";
import { pg } from "./admin/db";
import { cleanText, parseTallinnDate, tallinnDateString, tallinnTime } from "./admin/form";
import { CODE_HOLD_MINUTES } from "./discounts";
import { isEmail, normalizeEmail } from "./email";

// Gift cards (canvas "E-mails", 23.12): an amount with a code, bought in the store or given by the owner, spent at the
// checkout on any pack or the bundle, in as many parts as it takes. The balance is only ever changed here, with the
// card's row locked: an order that is paid takes its part (`spendCard`), a refund puts it back (`returnToCard`). An order
// waiting for its payment holds its part for half an hour, as a limited discount code does, so two checkouts cannot both
// spend the same money. A payment that comes later still counts: the money is in, and the card gives what it has left.

export type GiftCard = typeof giftCards.$inferSelect;

/** Why a gift card does not work. A card never paid for is `giftUnknown`, like one that does not exist. */
export type GiftProblem = "giftUnknown" | "giftVoided" | "giftExpired" | "giftEmpty" | "giftHeld";

// ---------------------------------------------------------------- the code

/** No letters or digits that look alike (0/O, 1/I/L, 2/Z, 5/S, 8/B). */
export const GIFT_ALPHABET = "ACDEFGHJKMNPQRTUVWXY34679";

/** The card's letter in the log of letters (mail_log); one the owner sent again has a tail of its own after it. */
export const giftMailKey = (id: string) => `gift:${id}`;

/** "SG-7KQ4-M9XP": eight random characters, about 37 bits. */
export function newGiftCode(): string {
  // only bytes under the largest multiple of the alphabet's length, so every character is as likely as the others
  const limit = 256 - (256 % GIFT_ALPHABET.length);
  let out = "";
  while (out.length < 8) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < limit && out.length < 8) out += GIFT_ALPHABET[b % GIFT_ALPHABET.length];
  }
  return `SG-${out.slice(0, 4)}-${out.slice(4)}`;
}

/** The code as stored, from what was typed ("sg 7kq4 m9xp"); null when it cannot be a gift card's. */
export function normalizeGiftCode(input: unknown): string | null {
  const v = typeof input === "string" ? input.toUpperCase().replace(/[\s\u2010-\u2015-]+/g, "") : "";
  if (v.length !== 10 || !v.startsWith("SG") || [...v.slice(2)].some((c) => !GIFT_ALPHABET.includes(c))) return null;
  return `SG-${v.slice(2, 6)}-${v.slice(6)}`;
}

/** A card works to the end of the same day a year later, in Estonian time. */
export function giftExpiry(from: Date): Date {
  const [y, m, d] = tallinnDateString(from).split("-").map(Number);
  return new Date(tallinnTime(y + 1, m, d + 1).getTime() - 1);
}

// ---------------------------------------------------------------- spending

/**
 * Whose checkout asks, and for which packs (a bundle's three): their own earlier attempt at exactly the same packs holds
 * nothing against them, since nobody gains by paying for the same packs twice. Any other attempt does.
 */
export type GiftBuyer = { userId: string; packIds: readonly string[] };

/** What orders waiting for their payment hold of a card now. */
async function heldOn(db: Q, cardId: string, buyer: GiftBuyer, now: Date): Promise<number> {
  const since = new Date(now.getTime() - CODE_HOLD_MINUTES * 60_000);
  const waiting = await db
    .select({ id: orders.id, userId: orders.userId, packId: orders.packId, cents: orders.giftCardCents })
    .from(orders)
    .where(and(eq(orders.giftCardId, cardId), eq(orders.status, "pending"), gte(orders.createdAt, since)));
  const ownBundles = waiting.filter((o) => o.userId === buyer.userId && !o.packId).map((o) => o.id);
  const inBundles = ownBundles.length ? await db.select().from(orderPacks).where(inArray(orderPacks.orderId, ownBundles)) : [];
  const wanted = [...buyer.packIds].sort().join();
  const same = (o: (typeof waiting)[number]) =>
    o.userId === buyer.userId && (o.packId ? [o.packId] : inBundles.filter((p) => p.orderId === o.id).map((p) => p.packId).sort()).join() === wanted;
  return waiting.reduce((held, o) => (same(o) ? held : held + o.cents), 0);
}

export type GiftCheck = { ok: true; card: GiftCard; availableCents: number } | { ok: false; problem: GiftProblem };

/** Looks a typed card up and says how much of it this buyer can spend now. `lock` keeps its row until the transaction ends. */
export async function checkGiftCard(db: Q, input: unknown, buyer: GiftBuyer, now = new Date(), lock = false): Promise<GiftCheck> {
  const code = normalizeGiftCode(input);
  if (!code) return { ok: false, problem: "giftUnknown" };
  const found = db.select().from(giftCards).where(and(eq(giftCards.code, code), isNotNull(giftCards.activatedAt)));
  const [card] = await (lock ? found.for("update") : found.limit(1));
  if (!card) return { ok: false, problem: "giftUnknown" };
  if (card.voidedAt) return { ok: false, problem: "giftVoided" };
  if (card.balanceCents <= 0) return { ok: false, problem: "giftEmpty" };
  if (card.expiresAt <= now) return { ok: false, problem: "giftExpired" };
  const availableCents = card.balanceCents - (await heldOn(db, card.id, buyer, now));
  return availableCents > 0 ? { ok: true, card, availableCents } : { ok: false, problem: "giftHeld" };
}

/**
 * Takes a paid order's part from its card, once. Run it in the transaction that marks the order paid, before anything is
 * granted: false means the card does not cover the part any more (the order was paid after its hold ran out and the card
 * had been spent or stopped meanwhile). Then nothing is taken, and nothing may be granted either: otherwise one card
 * could pay for any number of old checkouts.
 */
export async function spendCard(t: Q, order: { id: string; giftCardId: string | null; giftCardCents: number }, now = new Date()): Promise<boolean> {
  if (order.giftCardCents <= 0) return true;
  if (!order.giftCardId) return false;
  const [card] = await t.select().from(giftCards).where(eq(giftCards.id, order.giftCardId)).for("update");
  if (!card || card.voidedAt || card.balanceCents < order.giftCardCents) return false;
  const cents = order.giftCardCents;
  const taken = await pg(t)
    .insert(giftCardUses)
    .values({ cardId: card.id, orderId: order.id, amountCents: cents, createdAt: now })
    .onConflictDoNothing({ target: giftCardUses.orderId })
    .returning({ id: giftCardUses.id });
  if (taken.length) await t.update(giftCards).set({ balanceCents: card.balanceCents - cents }).where(eq(giftCards.id, card.id));
  return true;
}

/** Puts back what a refunded order took from a card, once; answers how much, and whether the card can still be spent (null: nothing went back). */
export async function returnToCard(t: Q, orderId: string, now = new Date()): Promise<{ cents: number; card: "live" | "expired" | "void" } | null> {
  const [use] = await pg(t)
    .update(giftCardUses)
    .set({ returnedAt: now })
    .where(and(eq(giftCardUses.orderId, orderId), isNull(giftCardUses.returnedAt)))
    .returning();
  if (!use) return null;
  const [card] = await pg(t)
    .update(giftCards)
    .set({ balanceCents: sql`least(${giftCards.amountCents}, ${giftCards.balanceCents} + ${use.amountCents})` })
    .where(eq(giftCards.id, use.cardId))
    .returning({ voidedAt: giftCards.voidedAt, expiresAt: giftCards.expiresAt });
  return { cents: use.amountCents, card: card.voidedAt ? "void" : card.expiresAt <= now ? "expired" : "live" };
}

// ---------------------------------------------------------------- making cards

export type GiftDetails = {
  amountCents: number;
  recipientEmail: string;
  senderName: string;
  message: string | null;
  /** The day the letter goes out; null: at once. */
  sendAt: Date | null;
};

export const startOf = (sendAt: Date | null, now: Date) => (sendAt && sendAt > now ? sendAt : now);

/** Writes a card down: waiting for its order's payment, or working at once (`orderId` null: the owner gives it; `active`: paid for already). */
export async function createGiftCard(
  t: Q,
  d: GiftDetails & { locale: Locale; orderId: string | null; note?: string | null; active?: boolean },
  now = new Date(),
): Promise<GiftCard> {
  for (let i = 0; i < 5; i++) {
    const [row] = await pg(t)
      .insert(giftCards)
      .values({
        code: newGiftCode(),
        orderId: d.orderId,
        amountCents: d.amountCents,
        balanceCents: d.amountCents,
        recipientEmail: d.recipientEmail,
        senderName: d.senderName,
        message: d.message,
        sendAt: d.sendAt,
        locale: d.locale,
        note: d.note ?? null,
        activatedAt: d.orderId && !d.active ? null : now,
        expiresAt: giftExpiry(startOf(d.sendAt, now)),
        createdAt: now,
      })
      .onConflictDoNothing({ target: giftCards.code })
      .returning();
    if (row) return row;
  }
  throw new Error("no free gift card code");
}

/**
 * The card a now paid order bought starts working; its year begins today, or on the day its letter goes out. A payment
 * that comes after the unpaid card was swept away still brings a card: a new one, to the buyer, to pass on.
 */
export async function activateCard(t: Q, order: Pick<typeof orders.$inferSelect, "id" | "email" | "locale" | "priceCents">, now = new Date()): Promise<void> {
  const [found] = await t.select().from(giftCards).where(eq(giftCards.orderId, order.id)).for("update");
  const card =
    found ??
    (await createGiftCard(t, { amountCents: order.priceCents, recipientEmail: order.email, senderName: "SASSYGAME", message: null, sendAt: null, locale: isLocale(order.locale) ? order.locale : "et", orderId: order.id }, now));
  if (!card.activatedAt) await t.update(giftCards).set({ activatedAt: now, expiresAt: giftExpiry(startOf(card.sendAt, now)) }).where(eq(giftCards.id, card.id));
}

/** The card of a refunded order stops working; answers what had been spent from it already, or null when there is no card. */
export async function voidCardOfOrder(t: Q, orderId: string, now = new Date()): Promise<{ spentCents: number } | null> {
  const [card] = await pg(t).update(giftCards).set({ voidedAt: now }).where(eq(giftCards.orderId, orderId)).returning();
  return card ? { spentCents: card.amountCents - card.balanceCents } : null;
}

export async function giftCardOfOrder(db: Q, orderId: string): Promise<GiftCard | null> {
  const [card] = await db.select().from(giftCards).where(eq(giftCards.orderId, orderId)).limit(1);
  return card ?? null;
}

const UNPAID_DAYS = 14;

/** Cards nobody paid for: with them go the addresses typed for them. */
export async function sweepUnpaidCards(db: Q, now = new Date()): Promise<number> {
  const old = new Date(now.getTime() - UNPAID_DAYS * 86_400_000);
  return (await pg(db).delete(giftCards).where(and(isNull(giftCards.activatedAt), lt(giftCards.createdAt, old))).returning({ id: giftCards.id })).length;
}

// ---------------------------------------------------------------- what the store sells

const GIFT_KEY = "gift_cards";
export const GIFT_MIN_CENTS = 100;
export const GIFT_MAX_CENTS = 50_000;
export const GIFT_AMOUNTS_MAX = 6;

export type GiftSettings = { enabled: boolean; amounts: number[] };
export const GIFT_DEFAULTS: GiftSettings = { enabled: true, amounts: [1500, 2500, 5000] };

const stored = z.object({
  enabled: z.boolean().catch(GIFT_DEFAULTS.enabled),
  amounts: z.array(z.number().int().min(GIFT_MIN_CENTS).max(GIFT_MAX_CENTS)).min(1).max(GIFT_AMOUNTS_MAX).catch(GIFT_DEFAULTS.amounts),
});

export function parseGiftSettings(value: unknown): GiftSettings {
  return stored.parse({ ...GIFT_DEFAULTS, ...(value && typeof value === "object" ? value : {}) });
}

export async function loadGiftSettings(db: Q): Promise<GiftSettings> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, GIFT_KEY)).limit(1);
  return parseGiftSettings(row?.value);
}

export async function saveGiftSettings(db: Q, value: GiftSettings, now = new Date()): Promise<void> {
  await pg(db).insert(settings).values({ key: GIFT_KEY, value, updatedAt: now }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: now } });
}

export const GIFT_MESSAGE_MAX = 300;
export const GIFT_SENDER_MAX = 60;
/** A letter can wait for its day this long. */
export const GIFT_AHEAD_DAYS = 180;

export type GiftField = "amount" | "email" | "sender" | "message" | "sendOn";

/** The first and the last day the letter can wait for ("2026-12-27"): from tomorrow. */
export function giftSendDays(now = new Date()): { min: string; max: string } {
  const [y, m, d] = tallinnDateString(now).split("-").map(Number);
  const day = (n: number) => new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10);
  return { min: day(1), max: day(GIFT_AHEAD_DAYS) };
}

/** The part of the form that a gift card and a present share: who gets it, from whom, a few words and the day. */
export function readGiftWords(input: Record<string, unknown>, now = new Date()): { fields: Exclude<GiftField, "amount">[]; words: Omit<GiftDetails, "amountCents"> } {
  const fields: Exclude<GiftField, "amount">[] = [];
  const recipientEmail = normalizeEmail(cleanText(input.email));
  if (!isEmail(recipientEmail)) fields.push("email");
  const senderName = cleanText(input.sender).replace(/\s+/g, " ");
  if (!senderName || senderName.length > GIFT_SENDER_MAX) fields.push("sender");
  const message = cleanText(input.message);
  if (message.length > GIFT_MESSAGE_MAX) fields.push("message");
  const sendOn = cleanText(input.sendOn);
  const { max } = giftSendDays(now);
  const today = tallinnDateString(now);
  const sendAt = sendOn && sendOn !== today ? parseTallinnDate(sendOn) : null;
  if (sendOn && sendOn !== today && (!sendAt || sendOn < today || sendOn > max)) fields.push("sendOn");
  return { fields, words: { recipientEmail, senderName, message: message || null, sendAt } };
}

/** The buying form as typed: the card's details, or the fields that are wrong. A day that is today means at once. */
export function parseGiftForm(input: Record<string, unknown>, amounts: readonly number[], now = new Date()): { ok: true; gift: GiftDetails } | { ok: false; fields: GiftField[] } {
  const amountCents = Number(input.amount);
  const { fields, words } = readGiftWords(input, now);
  const wrong: GiftField[] = [...(amounts.includes(amountCents) ? [] : (["amount"] as const)), ...fields];
  return wrong.length ? { ok: false, fields: wrong } : { ok: true, gift: { amountCents, ...words } };
}
