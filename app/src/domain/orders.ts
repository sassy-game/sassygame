import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Q } from "@/db/client";
import type * as schema from "@/db/schema";
import { entitlements, orderPacks, orders, packs } from "@/db/schema";
import type { Locale } from "@/i18n/config";
import { creatorForOrder } from "./attribution";
import { applyDiscount, checkCode, limitProblem, normalizeCode, type CodeProblem, type DiscountCode, type Totals } from "./discounts";
import { WORLD_OF_KIND, WORLDS } from "./game-kinds";
import { grantPack, type Pack } from "./packs";

// Orders: one purchase attempt of one pack, or of the bundle (three packs in order_packs, see bundle.ts). The price always comes from the pack row and the discount from the code row, never from
// the browser. A paid order grants the pack in the same transaction, and marking an order paid is idempotent: the first call moves
// it to paid, every later call (a webhook retry, the return page, a reload) changes nothing.

export type Order = typeof orders.$inferSelect;

/** The provider of an order that cost nothing (a 100 % discount): no payment was taken. */
export const FREE_PROVIDER = "free";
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

export type OrderPack = { id: string; title: Pack["title"]; slug: string; priceCents: number };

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
  for (const r of rows) out.set(r.orderId, [...(out.get(r.orderId) ?? []), { id: r.id, title: r.title, slug: r.slug, priceCents: r.priceCents }]);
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

/** What a checkout with this code would cost (for the code check on the checkout page). */
export async function quote(db: Q, pack: Pick<Pack, "priceCents">, codeInput: unknown, now = new Date()): Promise<({ ok: true; code: string | null } & Totals) | { ok: false; problem: CodeProblem }> {
  const typed = normalizeCode(codeInput);
  if (!typed) return { ok: true, code: null, ...applyDiscount(pack.priceCents, null) };
  const check = await checkCode(db, typed, now);
  if (!check.ok) return check;
  return { ok: true, code: check.code.code, ...applyDiscount(pack.priceCents, check.code) };
}

export type PlaceInput = {
  user: { id: string; email: string };
  pack: Pick<Pack, "id" | "priceCents">;
  /** As typed; blank = no code. */
  codeInput?: unknown;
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
  /** The typed code does not work: nothing was created. */
  | { kind: "code"; problem: CodeProblem }
  /** Granted without payment: a free pack (no order) or a 100 % discount (a paid order of 0). */
  | { kind: "granted"; order: Order | null }
  /** A pending order: send the person to the provider. */
  | { kind: "pending"; order: Order };

/**
 * Starts the purchase of one pack. The price is the pack's, the discount the code's (checked again here), the creator from
 * attribution.ts. A free pack is granted at once; a total of 0 is recorded as a paid order and granted in one transaction;
 * anything else is a pending order. With a code, the order is written under the code's lock, and a limited code is checked
 * against limitProblem there, so its last use cannot be taken twice.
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
    const check = await checkCode(db, typed, now);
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

  if (totals.totalCents > 0 && code?.maxUses == null) return { kind: "pending", order: await insertOrder(db, input.prefix, values) };

  return inTx(db, async (t) => {
    if (code) {
      await lockCode(t, code.id);
      const problem = await limitProblem(t, code, now, user.id, pack.id);
      if (problem) return { kind: "code", problem } as const;
    }
    if (totals.totalCents > 0) return { kind: "pending", order: await insertOrder(t, input.prefix, values) } as const;
    const order = await insertOrder(t, input.prefix, { ...values, provider: FREE_PROVIDER, status: "paid", paidAt: now });
    await grantPack(t, user.id, pack.id, "purchase", order.id);
    return { kind: "granted", order } as const;
  });
}

export type BundlePlaceInput = {
  user: { id: string; email: string };
  /** One per world, already checked against the offer (bundle.ts resolvePicks). */
  packs: Pick<Pack, "id" | "priceCents">[];
  /** The bundle price from the settings; the order costs this or the packs' own sum, whichever is lower. */
  bundlePriceCents: number;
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
 * price, in one transaction. No discount codes. Nothing is created when the person already owns one of the packs.
 */
export async function placeBundleOrder(db: Q, input: BundlePlaceInput): Promise<{ kind: "owned" } | { kind: "pending"; order: Order }> {
  const now = input.now ?? new Date();
  const { user } = input;
  for (const p of input.packs) if (await owns(db, user.id, p.id)) return { kind: "owned" };
  const separate = input.packs.reduce((s, p) => s + p.priceCents, 0);
  const price = Math.min(input.bundlePriceCents, separate);
  if (input.packs.length === 0 || price <= 0) throw new RangeError("a bundle order needs packs and a price");
  const creatorId = await creatorForOrder(db, { refSlug: input.refSlug });
  return inTx(db, async (t) => {
    const order = await insertOrder(t, input.prefix, {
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
    });
    await t.insert(orderPacks).values(input.packs.map((p) => ({ orderId: order.id, packId: p.id, priceCents: p.priceCents })));
    return { kind: "pending", order } as const;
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
  /** This call paid it and granted the pack (a bundle's packs). */
  | { kind: "paid"; order: Order };

/**
 * Marks an order paid and grants its pack, in one transaction. `amountCents` and `currency` are what the provider says was paid;
 * they must be the stored order's exactly. Idempotent: only the first call (status pending, failed or cancelled, never paid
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
      if (row.userId) for (const packId of await packIdsOfOrder(t, row)) await grantPack(t, row.userId, packId, "purchase", row.id);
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

/** Remembers the provider's own id of the order (Montonio's uuid). */
export async function setProviderOrderId(db: Q, orderId: string, providerOrderId: string): Promise<void> {
  await db.update(orders).set({ providerOrderId, updatedAt: new Date() }).where(eq(orders.id, orderId));
}

/** A person's paid orders, newest first, with the packs' titles and slugs (purchase history); a bundle lists its three. */
export async function paidOrdersOf(db: Q, userId: string) {
  const rows = await db
    .select({
      id: orders.id,
      reference: orders.reference,
      amountCents: orders.amountCents,
      discountCents: orders.discountCents,
      discountCode: orders.discountCode,
      paidAt: orders.paidAt,
      packTitle: packs.title,
      packSlug: packs.slug,
    })
    .from(orders)
    .leftJoin(packs, eq(orders.packId, packs.id))
    .where(and(eq(orders.userId, userId), eq(orders.status, "paid")))
    .orderBy(desc(orders.paidAt));
  const bundles = await bundlePacksOf(db, rows.filter((r) => !r.packSlug).map((r) => r.id));
  return rows.map(({ packTitle, packSlug, ...r }) => ({
    ...r,
    bundle: !packSlug,
    packs: packSlug ? [{ title: packTitle ?? {}, slug: packSlug }] : (bundles.get(r.id) ?? []).map((p) => ({ title: p.title, slug: p.slug })),
  }));
}
