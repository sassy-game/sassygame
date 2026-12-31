import { and, desc, eq, ilike, inArray, isNotNull, isNull, like, or, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { giftCards, giftCardUses, mailLog, orders } from "@/db/schema";
import { isEmail, normalizeEmail } from "@/domain/email";
import {
  createGiftCard,
  GIFT_AMOUNTS_MAX,
  GIFT_MAX_CENTS,
  GIFT_MESSAGE_MAX,
  GIFT_MIN_CENTS,
  GIFT_SENDER_MAX,
  giftMailKey,
  newGiftCode,
  normalizeGiftCode,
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
import { giftLetterLog, letterLost } from "./letters";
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
/** The card with this very code, as the owner typed or pasted it; null when there is none. */
export async function giftCardByCode(db: Q, input: unknown): Promise<string | null> {
  const code = normalizeGiftCode(input);
  if (!code) return null;
  const [r] = await db.select({ id: giftCards.id }).from(giftCards).where(and(eq(giftCards.code, code), isNotNull(giftCards.activatedAt))).limit(1);
  return r?.id ?? null;
}

export async function listGiftCards(db: Q, q?: string, cardId?: string) {
  const pattern = q ? containsPattern(q) : null;
  const bare = q?.replace(/[\s-]+/g, "") ?? "";
  const rows = await db
    .select({ card: giftCards, order: { id: orders.id, reference: orders.reference, email: orders.email }, letterLost: letterLost(giftCards.sentAt), letterTried: sql<boolean>`${mailLog.id} is not null` })
    .from(giftCards)
    .leftJoin(orders, eq(giftCards.orderId, orders.id))
    .leftJoin(mailLog, giftLetterLog)
    .where(
      and(
        isNotNull(giftCards.activatedAt),
        cardId ? eq(giftCards.id, cardId) : undefined,
        pattern
          ? or(
              bare ? sql`replace(${giftCards.code}, '-', '') ilike ${containsPattern(bare)}` : undefined,
              ilike(giftCards.recipientEmail, pattern),
              ilike(giftCards.senderName, pattern),
              ilike(giftCards.note, pattern),
              ilike(orders.email, pattern),
              ilike(orders.reference, pattern),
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

/**
 * What can be put right on a card: a mistyped address and the owner's own note. If a letter may have gone to the old
 * address and nothing has been bought with the card, it gets a new code: whoever has that letter must not be able to
 * spend it. The new address then gets a letter of its own. A card already spent from keeps its code, somebody uses it.
 *
 * A checkout begun with the old code points at the card, not at the code, and can still be paid later. Such orders go with
 * the old code to a stopped card, so that they take nothing from the new one (paid, they are "short": orders.ts).
 */
export async function saveGiftCard(db: Q, id: string, input: Record<string, unknown>): Promise<FormResult> {
  const recipientEmail = normalizeEmail(cleanText(input.recipientEmail));
  const note = cleanText(input.note);
  const errors: FieldErrors = {};
  if (!isEmail(recipientEmail)) errors.recipientEmail = GIVE_ERRORS.email;
  if (note.length > NOTE_MAX) errors.note = `Kuni ${NOTE_MAX} märki.`;
  if (Object.keys(errors).length) return fail(errors);
  return pg(db).transaction(async (tx): Promise<FormResult> => {
    // locked before the log is read, as with a present (savePresentReceiver)
    const [card] = await tx.select().from(giftCards).where(eq(giftCards.id, id)).for("update");
    if (!card) return fail({ _: "Kinkekaarti ei leitud." });
    const key = giftMailKey(id);
    let gone = false;
    if (card.recipientEmail !== recipientEmail && !card.voidedAt && card.balanceCents === card.amountCents) {
      const tried = await tx.select({ id: mailLog.id }).from(mailLog).where(or(eq(mailLog.key, key), like(mailLog.key, `${key}:%`))).limit(1);
      gone = !!card.sentAt || tried.length > 0;
    }
    // the old letter keeps its place in the log under another name, so the new address gets one of its own
    if (gone) await tx.update(mailLog).set({ key: `${key}:${crypto.randomUUID()}` }).where(eq(mailLog.key, key));
    await tx
      .update(giftCards)
      .set({ recipientEmail, note: note || null, ...(gone ? { code: newGiftCode(), sentAt: null } : {}) })
      .where(eq(giftCards.id, id));
    if (gone) {
      const counting = and(eq(orders.giftCardId, id), isNull(orders.paidAt), inArray(orders.status, ["pending", "failed", "cancelled"]));
      if ((await tx.select({ id: orders.id }).from(orders).where(counting).limit(1)).length) {
        const now = new Date();
        const [old] = await tx
          .insert(giftCards)
          .values({ ...card, id: undefined, orderId: null, sentAt: card.sentAt ?? now, voidedAt: now, note: "Vana kood. Õigel aadressil on uus kaart." })
          .returning({ id: giftCards.id });
        await tx.update(orders).set({ giftCardId: old.id }).where(counting);
      }
    }
    return { ok: true, value: undefined };
  });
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
