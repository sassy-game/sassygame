import { and, desc, eq, ilike, inArray, isNotNull, or, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { giftCards, giftCardUses, orders } from "@/db/schema";
import { isEmail, normalizeEmail } from "@/domain/email";
import {
  createGiftCard,
  GIFT_AMOUNTS_MAX,
  GIFT_MAX_CENTS,
  GIFT_MESSAGE_MAX,
  GIFT_MIN_CENTS,
  GIFT_SENDER_MAX,
  parseGiftForm,
  saveGiftSettings,
  type GiftCard,
  type GiftField,
  type GiftSettings,
} from "@/domain/gift-cards";
import { isLocale } from "@/i18n/config";
import { parseEuros } from "@/lib/money";
import { pg } from "./db";
import { checkField, cleanText, fail, type FieldErrors, type FormResult } from "./form";
import { containsPattern } from "./orders";

// Kinkekaardid (docs/design/admin.md 6.13): the cards sold and given, what was spent of each, giving one, stopping one,
// and the amounts the store sells. A card whose payment never came is not here: it is not a card yet.

export type GiftState = "live" | "used" | "expired" | "void";
export const GIFT_STATE_LABEL: Record<GiftState, string> = { live: "Kehtib", used: "Kasutatud", expired: "Aegunud", void: "Tühistatud" };

export function giftState(card: Pick<GiftCard, "voidedAt" | "balanceCents" | "expiresAt">, now = new Date()): GiftState {
  if (card.voidedAt) return "void";
  if (card.balanceCents <= 0) return "used";
  return card.expiresAt <= now ? "expired" : "live";
}

export const GIFTS_SHOWN = 100;

/**
 * The cards, newest first, with the order each came from and what it paid for. `q` looks in the code (with or without
 * its dashes), the two people, the buyer's e-mail, the order's reference and the owner's note. `cardId` is one card, for
 * links from elsewhere in the admin: a code is as good as money, so no link carries it in its address.
 */
export async function listGiftCards(db: Q, q?: string, cardId?: string) {
  const like = q ? containsPattern(q) : null;
  const bare = q?.replace(/[\s-]+/g, "") ?? "";
  const rows = await db
    .select({ card: giftCards, order: { id: orders.id, reference: orders.reference, email: orders.email } })
    .from(giftCards)
    .leftJoin(orders, eq(giftCards.orderId, orders.id))
    .where(
      and(
        isNotNull(giftCards.activatedAt),
        cardId ? eq(giftCards.id, cardId) : undefined,
        like
          ? or(
              bare ? sql`replace(${giftCards.code}, '-', '') ilike ${containsPattern(bare)}` : undefined,
              ilike(giftCards.recipientEmail, like),
              ilike(giftCards.senderName, like),
              ilike(giftCards.note, like),
              ilike(orders.email, like),
              ilike(orders.reference, like),
            )
          : undefined,
      ),
    )
    .orderBy(desc(giftCards.createdAt), desc(giftCards.id))
    .limit(GIFTS_SHOWN + 1);
  const shown = rows.slice(0, GIFTS_SHOWN);
  const ids = shown.map((r) => r.card.id);
  const uses = ids.length
    ? await db
        .select({
          cardId: giftCardUses.cardId,
          orderId: orders.id,
          reference: orders.reference,
          email: orders.email,
          amountCents: giftCardUses.amountCents,
          at: giftCardUses.createdAt,
          returnedAt: giftCardUses.returnedAt,
        })
        .from(giftCardUses)
        .innerJoin(orders, eq(giftCardUses.orderId, orders.id))
        .where(inArray(giftCardUses.cardId, ids))
        .orderBy(desc(giftCardUses.createdAt))
    : [];
  return {
    rows: shown.map((r) => ({ ...r, uses: uses.filter((u) => u.cardId === r.card.id) })),
    more: rows.length > GIFTS_SHOWN,
  };
}

const euros = (cents: number) => `${cents / 100} €`;
const AMOUNT_RANGE = `Summa on ${euros(GIFT_MIN_CENTS)} kuni ${euros(GIFT_MAX_CENTS)}.`;
const inRange = (cents: number | null): cents is number => cents !== null && cents >= GIFT_MIN_CENTS && cents <= GIFT_MAX_CENTS;

const GIVE_ERRORS: Record<GiftField, string> = {
  amount: AMOUNT_RANGE,
  email: "Kirjuta saaja e-posti aadress, nt nimi@näide.ee.",
  sender: `Kirjuta, kellelt kink on (kuni ${GIFT_SENDER_MAX} märki).`,
  message: `Kuni ${GIFT_MESSAGE_MAX} märki.`,
  sendOn: "Vali päev homsest kuni poole aastani või jäta tühjaks.",
};
const NOTE_MAX = 300;

/** "Kingi kaart": a card that works at once, without an order. Its letter is the caller's to send. */
export async function giveGiftCard(db: Q, input: Record<string, unknown>, now = new Date()): Promise<FormResult<GiftCard>> {
  const cents = parseEuros(cleanText(input.amount));
  const typed = parseGiftForm({ ...input, amount: cents }, inRange(cents) ? [cents] : [], now);
  const note = cleanText(input.note);
  const errors: FieldErrors = {};
  if (!typed.ok) for (const f of typed.fields) errors[f] = GIVE_ERRORS[f];
  if (note.length > NOTE_MAX) errors.note = `Kuni ${NOTE_MAX} märki.`;
  if (!typed.ok || errors.note) return fail(errors);
  const locale = cleanText(input.locale);
  const card = await createGiftCard(db, { ...typed.gift, locale: isLocale(locale) ? locale : "et", orderId: null, note: note || null }, now);
  return { ok: true, value: card };
}

/** What can be put right on a card: a mistyped address (its letter can then be sent again) and the owner's own note. */
export async function saveGiftCard(db: Q, id: string, input: Record<string, unknown>): Promise<FormResult> {
  const recipientEmail = normalizeEmail(cleanText(input.recipientEmail));
  const note = cleanText(input.note);
  const errors: FieldErrors = {};
  if (!isEmail(recipientEmail)) errors.recipientEmail = GIVE_ERRORS.email;
  if (note.length > NOTE_MAX) errors.note = `Kuni ${NOTE_MAX} märki.`;
  if (Object.keys(errors).length) return fail(errors);
  const [row] = await pg(db)
    .update(giftCards)
    .set({ recipientEmail, note: note || null })
    .where(eq(giftCards.id, id))
    .returning({ id: giftCards.id });
  return row ? { ok: true, value: undefined } : fail({ _: "Kinkekaarti ei leitud." });
}

/** Stops a card the owner gave. A bought one stops when its order is marked refunded: the buyer's money has to go back. */
export async function stopGiftCard(db: Q, id: string, now = new Date()): Promise<FormResult> {
  const [card] = await db.select().from(giftCards).where(eq(giftCards.id, id)).limit(1);
  if (!card) return fail({ _: "Kinkekaarti ei leitud." });
  if (card.orderId) return fail({ _: "Ostetud kaart lõpeb, kui märgid selle tellimuse tagastatuks." });
  if (card.voidedAt) return fail({ _: "See kaart on juba tühistatud." });
  await db.update(giftCards).set({ voidedAt: now }).where(eq(giftCards.id, id));
  return { ok: true, value: undefined, message: "Kaart enam ei kehti." };
}

/** "Summad poes": what can be bought, smallest first, and whether the store sells cards at all. Empty rows are left out. */
export async function saveGiftShop(db: Q, input: Record<string, unknown>): Promise<FormResult<GiftSettings>> {
  const typed = (Array.isArray(input.amounts) ? input.amounts : []).map((v) => cleanText(v)).filter(Boolean);
  const cents = typed.map(parseEuros);
  if (!cents.every(inRange)) return fail({ amounts: `${AMOUNT_RANGE} Kirjuta ainult number, nt 25.` });
  const amounts = [...new Set(cents)].sort((a, b) => a - b);
  if (!amounts.length) return fail({ amounts: "Jäta vähemalt üks summa. Kui sa kinkekaarte müüa ei taha, võta linnuke ära." });
  if (amounts.length > GIFT_AMOUNTS_MAX) return fail({ amounts: `Kuni ${GIFT_AMOUNTS_MAX} summat.` });
  const value = { enabled: checkField.parse(input.enabled), amounts };
  await saveGiftSettings(db, value);
  return { ok: true, value };
}
