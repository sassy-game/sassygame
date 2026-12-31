import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Q } from "@/db/client";
import type * as schema from "@/db/schema";
import { entitlements, giftCards, orderPacks, orders, packs, presents, users } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { creatorForOrder } from "./attribution";
import { applyDiscount, checkCode, limitProblem, normalizeCode, type CodeProblem, type DiscountCode, type Totals } from "./discounts";
import { WORLD_OF_KIND, WORLDS } from "./game-kinds";
import { activateCard, checkGiftCard, createGiftCard, spendCard, type GiftBuyer, type GiftDetails, type GiftProblem } from "./gift-cards";
import { grantPack, type Pack } from "./packs";
import { activatePresent, createPresent, type PresentDetails } from "./presents";

// Orders: one purchase attempt of one pack, of the bundle (three packs in order_packs, see bundle.ts), of either as a
// present for someone else (presents.ts) or of a gift card (gift-cards.ts). A gift card can pay for packs, wholly or in part; the provider then takes only the rest. The price always comes from the pack row and the discount from the code row, never from
// the browser. A paid order grants the pack in the same transaction, and marking an order paid is idempotent: the first call moves
// it to paid, every later call (a webhook retry, the return page, a reload) changes nothing.

export type Order = typeof orders.$inferSelect;

/** The provider of an order that cost nothing (a 100 % discount): no payment was taken. */
export const FREE_PROVIDER = "free";
/** The provider of an order a gift card paid for wholly. */
export const GIFT_PROVIDER = "gift_card";
export const DEFAULT_REFERENCE_PREFIX = "SG-";

/** 2 to 16 capitals, digits or hyphens, starting with a letter and not ending in a digit (so the number after it reads unambiguously). */
export const isReferencePrefix = (p: unknown): p is string => typeof p === "string" && /^[A-Z][A-Z0-9-]{1,15}$/.test(p) && !/\d$/.test(p);

/** An 8-digit number that does not start with 0. Uniqueness is the database's job (orders_reference_key); a clash is retried. */
export function referenceNumber(): string {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(10_000_000 + (a[0] % 90_000_000));
}

/** Does `ref` look like one of this environment's references (prefix + 6 to 12 digits)? */
export const isReference = (ref: unknown, prefix: string): ref is string =>
  typeof ref === "string" && ref.startsWith(prefix) && /^\d{6,12}$/.test(ref.slice(prefix.length));

// The casts: on the Db | Tx union, transaction() and returning() have no common overload (as in src/server/kv.ts).
const pg = (db: Q) => db as unknown as PostgresJsDatabase<typeof schema>;
/**
 * One person's payments and refunds go one after the other: a refund looks which other order still pays for the same pack,
 * and must not see one that is itself being refunded, or paid, at that moment. Taken after the order's own row. "No key": a
 * checkout that inserts an order for the same person meanwhile only needs the row to stay, and must not wait.
 */
export async function lockBuyer(t: Q, userId: string) {
  await t.execute(sql`select 1 from ${users} where ${users.id} = ${userId} for no key update`);
}

const inTx = <T>(db: Q, fn: (t: Q) => Promise<T>): Promise<T> => pg(db).transaction((t) => fn(t as unknown as Q));

async function lockCode(t: Q, codeId: string) {
  await t.execute(sql`select pg_advisory_xact_lock(hashtext(${"code:" + codeId}))`);
}

type NewOrder = Omit<typeof orders.$inferInsert, "reference" | "id">;

/** Inserts an order under a fresh reference (a clash with an existing one is retried with another number). */
async function insertOrder(db: Q, prefix: string, values: NewOrder): Promise<Order> {
  for (let i = 0; i < 5; i++) {
    const [row] = await pg(db)
      .insert(orders)
      .values({ ...values, reference: `${prefix}${referenceNumber()}` })
      .onConflictDoNothing({ target: orders.reference })
      .returning();
    if (row) return row;
  }
  throw new Error("no free order reference");
}

/** The packs an order is for: its own pack, or a bundle order's packs. */
export async function packIdsOfOrder(db: Q, order: Pick<Order, "id" | "packId">): Promise<string[]> {
  if (order.packId) return [order.packId];
  const rows = await db.select({ packId: orderPacks.packId }).from(orderPacks).where(eq(orderPacks.orderId, order.id));
  return rows.map((r) => r.packId);
}

export type OrderPack = { id: string; title: Pack["title"]; slug: string; kind: Pack["kind"]; priceCents: number };

/** For a list of orders: each bundle order's packs (title, slug, the price it had), in world order. One query. */
export async function bundlePacksOf(db: Q, orderIds: readonly string[]): Promise<Map<string, OrderPack[]>> {
  const out = new Map<string, OrderPack[]>();
  if (!orderIds.length) return out;
  const rows = await db
    .select({ orderId: orderPacks.orderId, id: packs.id, title: packs.title, slug: packs.slug, kind: packs.kind, priceCents: orderPacks.priceCents })
    .from(orderPacks)
    .innerJoin(packs, eq(orderPacks.packId, packs.id))
    .where(inArray(orderPacks.orderId, [...orderIds]));
  const rank = (k: Pack["kind"]) => WORLDS.indexOf(WORLD_OF_KIND[k]);
  rows.sort((a, b) => rank(a.kind) - rank(b.kind));
  for (const r of rows) out.set(r.orderId, [...(out.get(r.orderId) ?? []), { id: r.id, title: r.title, slug: r.slug, kind: r.kind, priceCents: r.priceCents }]);
  return out;
}

export async function orderByReference(db: Q, reference: string): Promise<Order | null> {
  const [row] = await db.select().from(orders).where(eq(orders.reference, reference)).limit(1);
  return row ?? null;
}

async function owns(db: Q, userId: string, packId: string): Promise<boolean> {
  const [row] = await db
    .select({ packId: entitlements.packId })
    .from(entitlements)
    .where(and(eq(entitlements.userId, userId), eq(entitlements.packId, packId)))
    .limit(1);
  return !!row;
}

export type CheckoutProblem = CodeProblem | GiftProblem;
export type Quote = Totals & {
  /** The discount code that counts, as stored. */
  code: string | null;
  /** The gift card that pays, and what stays on it after this purchase. */
  card: { code: string; leftCents: number } | null;
  giftCardCents: number;
  /** What is left to pay with money. */
  toPayCents: number;
};

/** What `toPay` costs a buyer with a gift card (none typed: all of it). A card is left alone when nothing is left to pay. */
async function withCard(db: Q, toPay: number, cardInput: unknown, buyer: GiftBuyer, now: Date, lock = false) {
  const none = { ok: true as const, cardId: null, card: null, giftCardCents: 0, toPayCents: toPay };
  if (!cardInput || toPay <= 0) return none;
  const c = await checkGiftCard(db, cardInput, buyer, now, lock);
  if (!c.ok) return c;
  const giftCardCents = Math.min(c.availableCents, toPay);
  return { ok: true as const, cardId: c.card.id, card: { code: c.card.code, leftCents: c.card.balanceCents - giftCardCents }, giftCardCents, toPayCents: toPay - giftCardCents };
}

/** What a checkout with this code and this gift card would cost, for the checkout page. */
export async function quote(
  db: Q,
  item: { priceCents: number; packIds: readonly string[]; userId: string },
  typed: { code?: unknown; card?: unknown },
  now = new Date(),
): Promise<({ ok: true } & Quote) | { ok: false; problem: CheckoutProblem }> {
  const wanted = normalizeCode(typed.code);
  const check = wanted ? await checkCode(db, wanted, now, item) : null;
  if (check && !check.ok) return check;
  const totals = applyDiscount(item.priceCents, check?.code ?? null);
  const paid = await withCard(db, totals.totalCents, typed.card, item, now);
  if (!paid.ok) return paid;
  return { ok: true, code: check?.code.code ?? null, ...totals, card: paid.card, giftCardCents: paid.giftCardCents, toPayCents: paid.toPayCents };
}

export type PlaceInput = {
  user: { id: string; email: string };
  pack: Pick<Pack, "id" | "priceCents">;
  /** As typed; blank = no code. */
  codeInput?: unknown;
  /** A gift card's code as typed; blank = none. */
  cardInput?: unknown;
  /** The `sg_ref` cookie (a creator slug), if any. */
  refSlug?: string | null;
  /** The payment provider that will take the money ("mock", "montonio"). */
  provider: string;
  locale: Locale;
  prefix: string;
  /** "Open it right away, I then have no 14-day right to return it" was ticked (the checkout asks it before every payment). */
  immediateAccess?: boolean;
  now?: Date;
};

export type PlaceResult =
  /** The person owns the pack already: nothing was created. */
  | { kind: "owned" }
  /** The typed code or gift card does not work: nothing was created. */
  | { kind: "code"; problem: CheckoutProblem }
  /** Granted without payment: a free pack (no order), a 100 % discount or a gift card that covers it (a paid order of 0). */
  | { kind: "granted"; order: Order | null }
  /** A pending order: send the person to the provider. */
  | { kind: "pending"; order: Order };

/**
 * Starts the purchase of one pack. The price is the pack's, the discount the code's (checked again here), the creator from
 * attribution.ts. A free pack is granted at once; a total of 0 is recorded as a paid order and granted in one transaction;
 * anything else is a pending order. With a code, the order is written under the code's lock, and a limited code is checked
 * against limitProblem there, so its last use cannot be taken twice. A gift card's row is locked the same way, so what
 * the order counts on is really there.
 */
export async function placeOrder(db: Q, input: PlaceInput): Promise<PlaceResult> {
  const now = input.now ?? new Date();
  const { user, pack } = input;
  if (await owns(db, user.id, pack.id)) return { kind: "owned" };
  if (pack.priceCents <= 0) {
    await grantPack(db, user.id, pack.id, "free");
    return { kind: "granted", order: null };
  }

  let code: DiscountCode | null = null;
  const typed = normalizeCode(input.codeInput);
  if (typed) {
    const check = await checkCode(db, typed, now, { userId: user.id, packIds: [pack.id] });
    if (!check.ok) return { kind: "code", problem: check.problem };
    code = check.code;
  }
  const totals = applyDiscount(pack.priceCents, code);
  const creatorId = await creatorForOrder(db, { codeCreatorId: code?.creatorId, refSlug: input.refSlug });
  const values: NewOrder = {
    userId: user.id,
    email: user.email,
    packId: pack.id,
    priceCents: totals.priceCents,
    discountCents: totals.discountCents,
    amountCents: totals.totalCents,
    discountCodeId: code?.id ?? null,
    discountCode: code?.code ?? null,
    creatorId,
    locale: input.locale,
    immediateAccessAt: input.immediateAccess ? now : null,
    provider: input.provider,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  if (totals.totalCents > 0 && code?.maxUses == null && !input.cardInput) return { kind: "pending", order: await insertOrder(db, input.prefix, values) };

  return inTx(db, async (t) => {
    if (code) {
      await lockCode(t, code.id);
      const problem = await limitProblem(t, code, now, user.id, pack.id);
      if (problem) return { kind: "code", problem } as const;
    }
    const paid = await withCard(t, totals.totalCents, input.cardInput, { userId: user.id, packIds: [pack.id] }, now, true);
    if (!paid.ok) return { kind: "code", problem: paid.problem } as const;
    const { order, granted } = await insertWithCard(t, input.prefix, values, paid, now);
    if (granted) await grantPack(t, user.id, pack.id, "purchase", order.id);
    return { kind: granted ? "granted" : "pending", order } as const;
  });
}

/** Writes the order with what its gift card pays: paid at once when nothing is left for the provider, else pending. */
async function insertWithCard(t: Q, prefix: string, values: NewOrder, paid: { cardId: string | null; giftCardCents: number; toPayCents: number }, now: Date) {
  const granted = paid.toPayCents <= 0;
  const order = await insertOrder(t, prefix, {
    ...values,
    amountCents: paid.toPayCents,
    giftCardId: paid.cardId,
    giftCardCents: paid.giftCardCents,
    ...(granted ? { provider: paid.cardId ? GIFT_PROVIDER : FREE_PROVIDER, status: "paid" as const, paidAt: now } : {}),
  });
  // the card's row is locked and its money was counted in this same transaction
  if (granted && !(await spendCard(t, order, now))) throw new Error("the gift card changed under its own lock");
  return { order, granted };
}

export type BundlePlaceInput = {
  user: { id: string; email: string };
  /** One per world, already checked against the offer (bundle.ts resolvePicks). */
  packs: Pick<Pack, "id" | "priceCents">[];
  /** The bundle price from the settings; the order costs this or the packs' own sum, whichever is lower. */
  bundlePriceCents: number;
  /** A gift card's code as typed; blank = none. */
  cardInput?: unknown;
  refSlug?: string | null;
  provider: string;
  locale: Locale;
  prefix: string;
  /** "Open it right away, I then have no 14-day right to return it" was ticked (the checkout asks it before every payment). */
  immediateAccess?: boolean;
  now?: Date;
};

/**
 * Starts the purchase of the bundle: one pending order (no pack of its own) and its packs in order_packs, each with its own
 * price, in one transaction. No discount codes, but a gift card can pay (all of it: a paid order, the packs granted at
 * once). Nothing is created when the person already owns one of the packs.
 */
export async function placeBundleOrder(
  db: Q,
  input: BundlePlaceInput,
): Promise<{ kind: "owned" } | { kind: "code"; problem: GiftProblem } | { kind: "pending" | "granted"; order: Order }> {
  const now = input.now ?? new Date();
  const { user } = input;
  for (const p of input.packs) if (await owns(db, user.id, p.id)) return { kind: "owned" };
  const separate = input.packs.reduce((s, p) => s + p.priceCents, 0);
  const price = Math.min(input.bundlePriceCents, separate);
  if (input.packs.length === 0 || price <= 0) throw new RangeError("a bundle order needs packs and a price");
  const creatorId = await creatorForOrder(db, { refSlug: input.refSlug });
  return inTx(db, async (t) => {
    const paid = await withCard(t, price, input.cardInput, { userId: user.id, packIds: input.packs.map((p) => p.id) }, now, true);
    if (!paid.ok) return { kind: "code", problem: paid.problem } as const;
    const values: NewOrder = {
      userId: user.id,
      email: user.email,
      packId: null,
      priceCents: price,
      discountCents: 0,
      amountCents: price,
      discountCodeId: null,
      discountCode: null,
      creatorId,
      locale: input.locale,
      immediateAccessAt: input.immediateAccess ? now : null,
      provider: input.provider,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };
    const { order, granted } = await insertWithCard(t, input.prefix, values, paid, now);
    await t.insert(orderPacks).values(input.packs.map((p) => ({ orderId: order.id, packId: p.id, priceCents: p.priceCents })));
    if (granted) for (const p of input.packs) await grantPack(t, user.id, p.id, "purchase", order.id);
    return { kind: granted ? "granted" : "pending", order } as const;
  });
}

export type GiftPlaceInput = {
  user: { id: string; email: string };
  /** Checked against what the store sells (gift-cards.ts parseGiftForm). */
  gift: GiftDetails;
  refSlug?: string | null;
  provider: string;
  locale: Locale;
  prefix: string;
  now?: Date;
};

/** Starts the purchase of a gift card: a pending order and the card it buys, which works once the order is paid. */
export async function placeGiftCardOrder(db: Q, input: GiftPlaceInput): Promise<Order> {
  const now = input.now ?? new Date();
  const { user, gift } = input;
  const creatorId = await creatorForOrder(db, { refSlug: input.refSlug });
  return inTx(db, async (t) => {
    const order = await insertOrder(t, input.prefix, {
      kind: "gift_card",
      userId: user.id,
      email: user.email,
      packId: null,
      priceCents: gift.amountCents,
      discountCents: 0,
      amountCents: gift.amountCents,
      creatorId,
      locale: input.locale,
      provider: input.provider,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    await createGiftCard(t, { ...gift, locale: input.locale, orderId: order.id }, now);
    return order;
  });
}

export type PresentPlaceInput = {
  user: { id: string; email: string };
  /** One pack, or the bundle's three (bundle.ts resolvePicks). What the buyer has themselves does not matter. */
  packs: Pick<Pack, "id" | "priceCents">[];
  /** What it costs: the pack's price, or what the bundle comes to. */
  priceCents: number;
  present: PresentDetails;
  refSlug?: string | null;
  provider: string;
  locale: Locale;
  prefix: string;
  now?: Date;
};

/**
 * Starts the purchase of a present: a pending order with its packs, and the present, whose link works once the order is
 * paid. The packs go to whoever opens the link, never to the buyer. No discount code and no gift card pays for it.
 */
export async function placePresentOrder(db: Q, input: PresentPlaceInput): Promise<Order> {
  const now = input.now ?? new Date();
  const { user, packs: list } = input;
  if (!list.length || input.priceCents <= 0) throw new RangeError("a present needs a pack and a price");
  const creatorId = await creatorForOrder(db, { refSlug: input.refSlug });
  return inTx(db, async (t) => {
    const order = await insertOrder(t, input.prefix, {
      kind: "present",
      userId: user.id,
      email: user.email,
      packId: list.length === 1 ? list[0].id : null,
      priceCents: input.priceCents,
      discountCents: 0,
      amountCents: input.priceCents,
      creatorId,
      locale: input.locale,
      provider: input.provider,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    if (list.length > 1) await t.insert(orderPacks).values(list.map((p) => ({ orderId: order.id, packId: p.id, priceCents: p.priceCents })));
    await createPresent(t, { ...input.present, locale: input.locale, orderId: order.id }, now);
    return order;
  });
}

export type PaidResult =
  | { kind: "unknown" }
  /** The amount or currency is not the order's: nothing changed (logged by the caller). */
  | { kind: "mismatch"; order: Order }
  /** Refunded orders are never paid again. */
  | { kind: "refused"; order: Order }
  /** Paid before: nothing changed. */
  | { kind: "already"; order: Order }
  /** The money came, but the gift card that was to pay the rest had been spent or stopped meanwhile: nothing was granted. */
  | { kind: "short"; order: Order }
  /** This call paid it and granted the pack (a bundle's packs), or made the bought gift card or the present's link work. */
  | { kind: "paid"; order: Order };

/**
 * Was this order paid without its gift card's part (`markPaid` "short")? Its packs were not granted; the owner gives the
 * money back or the packs by hand. Such an order keeps the card it counted on, with nothing taken from it.
 */
export const isShortOrder = (o: Pick<Order, "status" | "giftCardId" | "giftCardCents">) => o.status === "paid" && o.giftCardId !== null && o.giftCardCents === 0;

/**
 * Marks an order paid and grants its pack (or makes the gift card or the present it bought work), and takes a gift card's part from the
 * card, in one transaction. `amountCents` and `currency` are what the provider says was paid;
 * they must be the stored order's exactly. The card pays first: when it no longer covers its part, nothing is granted
 * (`isShortOrder`). Idempotent: only the first call (status pending, failed or cancelled, never paid
 * before) changes anything. A payment that arrives after a cancel still counts: the money is in.
 */
export async function markPaid(db: Q, reference: string, paid: { amountCents: number | null; currency: string | null }, now = new Date()): Promise<PaidResult> {
  const order = await orderByReference(db, reference);
  if (!order) return { kind: "unknown" };
  if (paid.amountCents !== order.amountCents || (paid.currency !== null && paid.currency.toUpperCase() !== "EUR")) return { kind: "mismatch", order };
  return inTx(db, async (t) => {
    const [row] = await pg(t)
      .update(orders)
      .set({ status: "paid", paidAt: now, updatedAt: now })
      .where(and(eq(orders.id, order.id), isNull(orders.paidAt), inArray(orders.status, ["pending", "failed", "cancelled"])))
      .returning();
    if (row) {
      if (row.userId) await lockBuyer(t, row.userId);
      if (!(await spendCard(t, row, now))) {
        const [short] = await pg(t).update(orders).set({ giftCardCents: 0 }).where(eq(orders.id, row.id)).returning();
        return { kind: "short", order: short } as const;
      }
      if (row.kind === "gift_card") await activateCard(t, row, now);
      else if (row.kind === "present") await activatePresent(t, row, now);
      else if (row.userId) for (const packId of await packIdsOfOrder(t, row)) await grantPack(t, row.userId, packId, "purchase", row.id);
      return { kind: "paid", order: row } as const;
    }
    const [current] = await t.select().from(orders).where(eq(orders.id, order.id)).limit(1);
    return current.status === "paid" ? ({ kind: "already", order: current } as const) : ({ kind: "refused", order: current } as const);
  });
}

/** A pending order that will not be paid: cancelled by the person, or failed at the provider. Anything else is left as it is. */
export async function markUnpaid(db: Q, reference: string, status: "cancelled" | "failed", now = new Date()): Promise<Order | null> {
  const [row] = await pg(db)
    .update(orders)
    .set({ status, updatedAt: now })
    .where(and(eq(orders.reference, reference), eq(orders.status, "pending")))
    .returning();
  return row ?? (await orderByReference(db, reference));
}

/**
 * The provider says the money went back before the order was ever marked paid here. It is closed for good, as a refunded
 * one: a "paid" notice of the same payment that comes late, or is sent again, must not open anything. Null: it is not one
 * of those (paid meanwhile, or closed already).
 */
export async function closeReversed(db: Q, orderId: string, now = new Date()): Promise<Order | null> {
  const [row] = await pg(db)
    .update(orders)
    .set({ status: "refunded", updatedAt: now })
    .where(and(eq(orders.id, orderId), isNull(orders.paidAt), inArray(orders.status, ["pending", "failed", "cancelled"])))
    .returning();
  return row ?? null;
}

/** Remembers the provider's own id of the order (Montonio's uuid). */
export async function setProviderOrderId(db: Q, orderId: string, providerOrderId: string): Promise<void> {
  await db.update(orders).set({ providerOrderId, updatedAt: new Date() }).where(eq(orders.id, orderId));
}

/** Is this the bundle's order, their own or a present (no pack of its own, and not a gift card)? */
export const isBundleOrder = (o: Pick<Order, "kind" | "packId">) => o.kind !== "gift_card" && !o.packId;

/** A person's paid orders, newest first, with the packs' titles and slugs (purchase history); a bundle lists its three, a gift card and a present who it is for. */
export async function paidOrdersOf(db: Q, userId: string) {
  const rows = await db
    .select({
      id: orders.id,
      kind: orders.kind,
      reference: orders.reference,
      amountCents: orders.amountCents,
      giftCardCents: orders.giftCardCents,
      discountCents: orders.discountCents,
      discountCode: orders.discountCode,
      paidAt: orders.paidAt,
      packTitle: packs.title,
      packSlug: packs.slug,
      // a present's order can have a card too, made for its receiver: that address is theirs, not the buyer's to see
      giftTo: sql<string | null>`case ${orders.kind} when 'gift_card' then ${giftCards.recipientEmail} when 'present' then ${presents.recipientEmail} end`,
      openedAt: presents.openedAt,
    })
    .from(orders)
    .leftJoin(packs, eq(orders.packId, packs.id))
    .leftJoin(giftCards, eq(giftCards.orderId, orders.id))
    .leftJoin(presents, eq(presents.orderId, orders.id))
    .where(and(eq(orders.userId, userId), eq(orders.status, "paid")))
    .orderBy(desc(orders.paidAt));
  const bundles = await bundlePacksOf(db, rows.filter((r) => r.kind !== "gift_card" && !r.packSlug).map((r) => r.id));
  return rows.map(({ packTitle, packSlug, ...r }) => ({
    ...r,
    bundle: r.kind !== "gift_card" && !packSlug,
    packs: packSlug ? [{ title: packTitle ?? {}, slug: packSlug }] : (bundles.get(r.id) ?? []).map((p) => ({ title: p.title, slug: p.slug })),
  }));
}
