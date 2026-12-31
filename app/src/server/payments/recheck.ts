import { and, asc, eq, isNull, lt } from "drizzle-orm";
import type { Q } from "@/db/client";
import { orders } from "@/db/schema";
import { markUnpaid, type Order } from "@/domain/orders";
import type { PaymentProvider } from "./provider";
import type { OnPaid } from "./routes";
import { settle, type Outcome } from "./settle";

// Orders left waiting because the provider's notice never reached us (or could not be used). Montonio closes an unpaid order
// itself after half an hour and tells us, so an order still waiting after an hour is one to ask about: the daily clean-up asks
// about all of them, and the admin about one ("Kontrolli makset").

/** null: the provider cannot be asked about this order, or did not answer. */
export async function recheckOrder(db: Q, provider: PaymentProvider | null, order: Order, onPaid?: OnPaid, now = new Date()): Promise<Outcome | null> {
  if (!provider || order.provider !== provider.name) return null;
  const event = await provider.look(order);
  if (!event) return null;
  const r = await settle(db, provider, event, now);
  if (r.kind === "unknown") return null;
  if (r.outcome === "paid" || r.outcome === "already") onPaid?.(r.order);
  return r.outcome;
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Asked about in one run, the oldest first, a few at a time. */
const PER_RUN = 60;
const AT_ONCE = 6;
/** After two weeks of asking, an order nobody paid is closed. Money that still comes counts (`markPaid`). */
const GIVE_UP_DAYS = 14;

/**
 * The daily run over waiting orders older than an hour. One that never got as far as the provider is cancelled after a day; the
 * rest are asked about. An order that was paid with another amount stays as it is, for the owner to look at.
 */
export async function recheckWaiting(db: Q, provider: PaymentProvider | null, onPaid?: OnPaid, now = new Date()): Promise<{ asked: number; settled: number; closed: number }> {
  const before = (ms: number) => new Date(now.getTime() - ms);
  const waiting = (older: Date) => and(eq(orders.status, "pending"), lt(orders.createdAt, older));
  const never = await db.select({ reference: orders.reference }).from(orders).where(and(waiting(before(DAY)), isNull(orders.providerOrderId))).limit(500);
  for (const o of never) await markUnpaid(db, o.reference, "cancelled", now);
  const out = { asked: 0, settled: 0, closed: never.length };

  const list = await db.select().from(orders).where(waiting(before(HOUR))).orderBy(asc(orders.createdAt)).limit(PER_RUN);
  const mine = list.filter((o) => o.providerOrderId);
  for (let i = 0; i < mine.length; i += AT_ONCE) {
    await Promise.all(
      mine.slice(i, i + AT_ONCE).map(async (o) => {
        out.asked += 1;
        const outcome = await recheckOrder(db, provider, o, onPaid, now);
        if (outcome && outcome !== "pending" && outcome !== "mismatch" && outcome !== "ignored") out.settled += 1;
        else if (outcome !== "mismatch" && o.createdAt < before(GIVE_UP_DAYS * DAY)) {
          await markUnpaid(db, o.reference, "cancelled", now);
          out.closed += 1;
        }
      }),
    );
  }
  return out;
}
