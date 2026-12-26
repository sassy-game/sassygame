import { and, eq, isNotNull, isNull, lt } from "drizzle-orm";
import type { Q } from "@/db/client";
import { entitlements, orderPacks, orders, packs, presents } from "@/db/schema";
import { isLocale, type Locale } from "@/i18n/config";
import { pg } from "./admin/db";
import { WORLD_OF_KIND, WORLDS } from "./game-kinds";
import { GIFT_ALPHABET, createGiftCard, giftExpiry, readGiftWords, startOf, type GiftCard, type GiftField } from "./gift-cards";

// Presents (canvas "E-mails" b9, 25.12): a pack or the bundle bought for someone else. The buyer pays; the other person
// gets a letter, or the link itself from the buyer. Whoever opens the link first, signed in, gets the packs: once, within
// a year. A pack they already have is worth its price: they get a gift card for it instead, on the present's own order,
// so a refund stops that too.

export type Present = typeof presents.$inferSelect;

/** The link's secret: 20 characters without look-alikes or signs, because a chat cuts a link that ends in "-" or "_". About 93 bits. */
export function newPresentToken(): string {
  const limit = 256 - (256 % GIFT_ALPHABET.length);
  let out = "";
  while (out.length < 20) {
    for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < limit && out.length < 20) out += GIFT_ALPHABET[b % GIFT_ALPHABET.length];
  }
  return out;
}

/** The secret as stored, from an address; null when it cannot be one. */
export function normalizePresentToken(input: unknown): string | null {
  const v = typeof input === "string" ? input.toUpperCase() : "";
  return v.length === 20 && [...v].every((c) => GIFT_ALPHABET.includes(c)) ? v : null;
}

/** The receiver's letter in the log of letters (mail_log); one the owner sent again has a tail of its own after it. */
export const presentMailKey = (id: string) => `present:${id}`;

// ---------------------------------------------------------------- buying

export type PresentDetails = {
  /** Null: the buyer passes the link on. */
  recipientEmail: string | null;
  senderName: string;
  message: string | null;
  /** The day the letter goes out; null: at once. */
  sendAt: Date | null;
};
export type PresentField = Exclude<GiftField, "amount">;

/** The buying form as typed. With `how` "link" there is no letter, so no address and no day are asked. */
export function parsePresentForm(input: Record<string, unknown>, now = new Date()): { ok: true; present: PresentDetails } | { ok: false; fields: PresentField[] } {
  const byLink = input.how === "link";
  const { fields, words } = readGiftWords(byLink ? { ...input, sendOn: "" } : input, now);
  const wrong = byLink ? fields.filter((f) => f !== "email") : fields;
  if (wrong.length) return { ok: false, fields: wrong };
  return { ok: true, present: { ...words, recipientEmail: byLink ? null : words.recipientEmail } };
}

/** Writes a present down, waiting for its order's payment. */
export async function createPresent(t: Q, d: PresentDetails & { locale: Locale; orderId: string }, now = new Date()): Promise<Present> {
  const [row] = await pg(t)
    .insert(presents)
    .values({ ...d, token: newPresentToken(), expiresAt: giftExpiry(startOf(d.sendAt, now)), createdAt: now })
    .returning();
  return row;
}

/**
 * The present a now paid order bought starts working; its year begins today, or on the day its letter goes out. A payment
 * that comes after the unpaid present was swept away still brings one: without a receiver, for the buyer to pass on.
 */
export async function activatePresent(t: Q, order: Pick<typeof orders.$inferSelect, "id" | "locale">, now = new Date()): Promise<void> {
  const [found] = await t.select().from(presents).where(eq(presents.orderId, order.id)).for("update");
  const present =
    found ??
    (await createPresent(t, { recipientEmail: null, senderName: "SASSYGAME", message: null, sendAt: null, locale: isLocale(order.locale) ? order.locale : "et", orderId: order.id }, now));
  if (!present.activatedAt) await t.update(presents).set({ activatedAt: now, expiresAt: giftExpiry(startOf(present.sendAt, now)) }).where(eq(presents.id, present.id));
}

export async function presentOfOrder(db: Q, orderId: string): Promise<Present | null> {
  const [row] = await db.select().from(presents).where(eq(presents.orderId, orderId)).limit(1);
  return row ?? null;
}

const UNPAID_DAYS = 14;

/** Presents nobody paid for: with them go the addresses typed for them. */
export async function sweepUnpaidPresents(db: Q, now = new Date()): Promise<number> {
  const old = new Date(now.getTime() - UNPAID_DAYS * 86_400_000);
  return (await pg(db).delete(presents).where(and(isNull(presents.activatedAt), lt(presents.createdAt, old))).returning({ id: presents.id })).length;
}

// ---------------------------------------------------------------- opening

export type PresentState = "ready" | "opened" | "voided" | "expired";

export function presentState(p: Pick<Present, "openedAt" | "voidedAt" | "expiresAt">, now = new Date()): PresentState {
  if (p.voidedAt) return "voided";
  if (p.openedAt) return "opened";
  return p.expiresAt <= now ? "expired" : "ready";
}

/** The paid present behind a link, or null. */
export async function presentByToken(db: Q, input: unknown): Promise<Present | null> {
  const token = normalizePresentToken(input);
  if (!token) return null;
  const [row] = await db
    .select()
    .from(presents)
    .where(and(eq(presents.token, token), isNotNull(presents.activatedAt)))
    .limit(1);
  return row ?? null;
}

/** What `all` (the order's sum) is worth of the packs in `had`, each by its share of what the packs cost separately. */
export function shareOf(all: number, packs: readonly { packId: string; priceCents: number }[], had: ReadonlySet<string>): number {
  const sum = (list: readonly { priceCents: number }[]) => list.reduce((s, p) => s + p.priceCents, 0);
  const theirs = packs.filter((p) => had.has(p.packId));
  if (theirs.length === packs.length) return all;
  return theirs.length ? Math.round((all * sum(theirs)) / sum(packs)) : 0;
}

export type Opened =
  /** No such paid present. */
  | { kind: "unknown" }
  /** It cannot be opened (any more). */
  | { kind: "opened" | "voided" | "expired" }
  /** This person has opened it before: nothing changed. */
  | { kind: "mine" }
  /** This call opened it. `card`: a gift card for what they already had. */
  | { kind: "done"; card: GiftCard | null };

/**
 * Opens a present for a signed-in person, once: the present's row is locked, so of two people at the same moment one gets
 * it. The packs they did not have are theirs now; for the others they get a gift card for the same sum.
 */
export async function openPresent(db: Q, input: unknown, user: { id: string; email: string }, locale: Locale, now = new Date()): Promise<Opened> {
  const token = normalizePresentToken(input);
  if (!token) return { kind: "unknown" };
  return pg(db).transaction(async (tx) => {
    const t = tx as unknown as Q;
    const [found] = await t
      .select({ id: presents.id, orderId: presents.orderId })
      .from(presents)
      .where(and(eq(presents.token, token), isNotNull(presents.activatedAt)))
      .limit(1);
    if (!found) return { kind: "unknown" } as const;
    // the order first, as paying and refunding do: the other way round this and a refund could wait for each other
    const [order] = await t.select().from(orders).where(eq(orders.id, found.orderId)).for("share");
    const [present] = await t.select().from(presents).where(eq(presents.id, found.id)).for("update");
    // the link was replaced at this very moment (savePresentReceiver): the old one opens nothing
    if (present.token !== token) return { kind: "unknown" } as const;
    const state = presentState(present, now);
    if (state === "opened" && present.openedBy === user.id) return { kind: "mine" } as const;
    if (state !== "ready") return { kind: state } as const;
    await t.update(presents).set({ openedAt: now, openedBy: user.id }).where(eq(presents.id, present.id));

    const list = order.packId
      ? [{ packId: order.packId, priceCents: order.priceCents }]
      : await t.select({ packId: orderPacks.packId, priceCents: orderPacks.priceCents }).from(orderPacks).where(eq(orderPacks.orderId, order.id));
    // the insert itself says what they had: a check before it could miss a pack that arrives at the same moment
    const given = await pg(t)
      .insert(entitlements)
      .values(list.map((p) => ({ userId: user.id, packId: p.packId, source: "purchase" as const, orderId: order.id })))
      .onConflictDoNothing()
      .returning({ packId: entitlements.packId });
    const got = new Set(given.map((g) => g.packId));
    const cents = shareOf(order.amountCents, list, new Set(list.map((p) => p.packId).filter((id) => !got.has(id))));
    const card =
      cents > 0
        ? await createGiftCard(t, { amountCents: cents, recipientEmail: user.email, senderName: present.senderName, message: null, sendAt: null, locale, orderId: order.id, active: true }, now)
        : null;
    return { kind: "done", card } as const;
  });
}

/** A present's order and what it holds, as its page shows them; the bundle's three in world order. Whatever their state: a pack taken off sale is still theirs. */
export async function packsOfPresent(db: Q, present: Pick<Present, "orderId">) {
  const [order] = await db.select().from(orders).where(eq(orders.id, present.orderId)).limit(1);
  const list = order.packId
    ? await db.select().from(packs).where(eq(packs.id, order.packId))
    : (await db.select({ pack: packs }).from(orderPacks).innerJoin(packs, eq(orderPacks.packId, packs.id)).where(eq(orderPacks.orderId, order.id))).map((r) => r.pack);
  const rank = (p: (typeof list)[number]) => WORLDS.indexOf(WORLD_OF_KIND[p.kind]);
  return { order, packs: list.sort((a, b) => rank(a) - rank(b)) };
}

/** Which packs this order put on this person's account (for a present's receiver: the ones they did not have). */
export async function givenPackIds(db: Q, orderId: string, userId: string): Promise<Set<string>> {
  const rows = await db.select({ packId: entitlements.packId }).from(entitlements).where(and(eq(entitlements.orderId, orderId), eq(entitlements.userId, userId)));
  return new Set(rows.map((r) => r.packId));
}

/** The present of a refunded order stops: its link, if nobody opened it yet, and the packs it gave, wherever they are. */
export async function voidPresentOfOrder(t: Q, orderId: string, now = new Date()): Promise<{ opened: boolean } | null> {
  const [row] = await pg(t).update(presents).set({ voidedAt: now }).where(eq(presents.orderId, orderId)).returning();
  if (!row) return null;
  await t.delete(entitlements).where(eq(entitlements.orderId, orderId));
  return { opened: row.openedAt !== null };
}
