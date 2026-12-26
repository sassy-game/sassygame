import { and, count, eq, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { discountCodes, orders } from "@/db/schema";

// Discount codes: a percentage or a fixed amount off one pack. All money is integer cents and a total never goes below 0.
// A code works while it is active and inside its start/end dates. For `maxUses`, the code check on the checkout page counts
// paid orders; placing an order also counts other people's checkouts still pending (see limitProblem), under the code's lock,
// so payments that arrive close together cannot take a limited code past its limit. The checkout validates again on every
// attempt: what the browser showed is never trusted.

export type DiscountCode = typeof discountCodes.$inferSelect;

/** Why a code does not work. `unknown` also covers input that cannot be a code at all. */
export type CodeProblem = "unknown" | "otherPack" | "inactive" | "notStarted" | "expired" | "usedUp" | "held";

export type CodeCheck = { ok: true; code: DiscountCode } | { ok: false; problem: CodeProblem };

/** Codes are stored uppercase; people type them in any case and with stray spaces. */
export function normalizeCode(input: unknown): string {
  return typeof input === "string" ? input.replace(/\s+/g, "").toUpperCase() : "";
}

/** A plausible code (letters, digits, - and _, at most 40): anything else is not looked up. */
export const isCodeShape = (code: string) => /^[A-Z0-9_-]{1,40}$/.test(code);

/** The cents a code takes off `priceCents`: whole cents, at least 0, at most the price. */
export function discountCents(priceCents: number, code: Pick<DiscountCode, "percentOff" | "amountOffCents">): number {
  const price = Math.max(0, Math.trunc(priceCents));
  let off = 0;
  if (code.percentOff != null) off = Math.round((price * code.percentOff) / 100);
  else if (code.amountOffCents != null) off = Math.trunc(code.amountOffCents);
  return Math.min(price, Math.max(0, off));
}

export type Totals = { priceCents: number; discountCents: number; totalCents: number };

/** The price, the discount and what is left to pay (never below 0). */
export function applyDiscount(priceCents: number, code: Pick<DiscountCode, "percentOff" | "amountOffCents"> | null): Totals {
  const price = Math.max(0, Math.trunc(priceCents));
  const off = code ? discountCents(price, code) : 0;
  return { priceCents: price, discountCents: off, totalCents: price - off };
}

/** How many paid orders used this code. */
export async function paidUses(db: Q, codeId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(orders)
    .where(and(eq(orders.discountCodeId, codeId), eq(orders.status, "paid")));
  return row?.n ?? 0;
}

/** How long a pending checkout holds one use of a limited code. A payment is made within minutes of the checkout. */
export const CODE_HOLD_MINUTES = 30;

/**
 * Can `userId` place an order for `packId` with this code now? The code's own rules, and for a limited code: paid orders, plus
 * the purchases still pending from the last CODE_HOLD_MINUTES, one per person and pack (each could still be paid, but paying
 * for a pack twice is paying once too many, not a second use worth holding). The asking person's own earlier attempt at this
 * pack is left out, so a retry never locks them out; their pending checkouts for other packs do count. Uses taken only by
 * holds answer "held" (try again later), not "usedUp". A payment that arrives after its hold ran out still counts: the money
 * is in, so the limit can be passed then, and only then. Run it under the code's lock (orders.ts).
 */
export async function limitProblem(db: Q, code: DiscountCode, now: Date, userId: string, packId: string): Promise<CodeProblem | null> {
  const own = codeProblem(code, 0, now);
  if (own || code.maxUses == null) return own;
  const since = new Date(now.getTime() - CODE_HOLD_MINUTES * 60_000).toISOString();
  const [row] = await db
    .select({
      paid: sql<number>`count(*) filter (where ${orders.status} = 'paid')`.mapWith(Number),
      held: sql<number>`count(distinct (${orders.userId}, ${orders.packId})) filter (
        where ${orders.status} = 'pending' and ${orders.createdAt} >= ${since}::timestamptz
          and ${orders.userId} is not null and not (${orders.userId} = ${userId} and ${orders.packId} = ${packId})
      )`.mapWith(Number),
    })
    .from(orders)
    .where(eq(orders.discountCodeId, code.id));
  const paid = row?.paid ?? 0;
  if (paid >= code.maxUses) return "usedUp";
  if (paid + (row?.held ?? 0) >= code.maxUses) return "held";
  return null;
}

/** Can this code be used right now? Only the code row's own rules (dates are inclusive of the start, exclusive of the end). */
export function codeProblem(code: DiscountCode, uses: number, now: Date): CodeProblem | null {
  if (!code.active) return "inactive";
  if (code.startsAt && now < code.startsAt) return "notStarted";
  if (code.endsAt && now >= code.endsAt) return "expired";
  if (code.maxUses != null && uses >= code.maxUses) return "usedUp";
  return null;
}

/** Whose checkout asks, and for which packs. */
export type CodeBuyer = { userId: string; packIds: readonly string[] };

/**
 * Looks a typed code up and checks it. A personal code (a reminder's) works for its own person and pack only: for anyone
 * else, or when `buyer` is left out, it does not exist.
 */
export async function checkCode(db: Q, input: unknown, now = new Date(), buyer?: CodeBuyer): Promise<CodeCheck> {
  const value = normalizeCode(input);
  if (!isCodeShape(value)) return { ok: false, problem: "unknown" };
  const [code] = await db.select().from(discountCodes).where(eq(discountCodes.code, value)).limit(1);
  if (!code) return { ok: false, problem: "unknown" };
  if (code.userId && code.userId !== buyer?.userId) return { ok: false, problem: "unknown" };
  if (code.packId && buyer?.packIds.join() !== code.packId) return { ok: false, problem: buyer ? "otherPack" : "unknown" };
  const uses = code.maxUses != null ? await paidUses(db, code.id) : 0;
  const problem = codeProblem(code, uses, now);
  return problem ? { ok: false, problem } : { ok: true, code };
}
