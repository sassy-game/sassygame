import { and, asc, desc, eq, ilike, inArray, isNotNull, isNull, like, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { alias } from "drizzle-orm/pg-core";
import { creators, entitlements, giftCards, mailLog, orderPacks, orderStatusEnum, orders, packs, presents, users, withdrawals } from "@/db/schema";
import { isEmail, normalizeEmail } from "@/domain/email";
import { returnToCard, voidCardOfOrder } from "@/domain/gift-cards";
import { bundlePacksOf, isBundleOrder, isShortOrder, lockBuyer, packIdsOfOrder } from "@/domain/orders";
import { grantPack } from "@/domain/packs";
import { newPresentToken, presentMailKey, voidPresentOfOrder } from "@/domain/presents";
import { closeWithdrawalsOf } from "@/domain/withdrawals";
import { formatPrice } from "@/lib/money";
import { cleanText, fail, type FormResult } from "./form";
import { pg } from "./db";
import { letterLost, presentLetterLog } from "./letters";

// Orders: the list, marking one refunded and granting its pack by hand. A bundle order (no pack of its own) stands for its
// three packs (order_packs): the list names them, a refund takes them all back, granting gives them all. An order can also
// buy a gift card (a refund then stops the card), be paid with one (a refund puts that part back on it) or be a present,
// whose packs are its receiver's, never the buyer's (a refund stops the link, or takes the packs from the receiver).

export type Order = typeof orders.$inferSelect;
export type OrderStatus = Order["status"];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Ootel",
  paid: "Makstud",
  failed: "Ebaõnnestunud",
  cancelled: "Katkestatud",
  refunded: "Tagastatud",
};

export const orderFilterSchema = z.object({
  status: z.enum(orderStatusEnum.enumValues).optional().catch(undefined),
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .catch(undefined)
    .transform((v) => v || undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  /** One account's orders, or those of the person who sent a withdrawal statement: by id, so no e-mail goes into an address. */
  account: z.uuid().optional().catch(undefined),
  statement: z.uuid().optional().catch(undefined),
});
export type OrderFilter = z.output<typeof orderFilterSchema>;

/** A LIKE pattern that matches `q` literally anywhere. */
export const containsPattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const ORDERS_PER_PAGE = 50;

/** The gift card an order bought (or a present gave its receiver for a game they had), and the one that paid for it. */
const bought = alias(giftCards, "bought");
const used = alias(giftCards, "used");
/** Who opened a present. */
const opener = alias(users, "opener");
const selectOrders = (db: Q) =>
  pg(db)
    .select({
      order: orders,
      packTitle: packs.title,
      packSlug: packs.slug,
      creatorName: creators.name,
      bought: { id: bought.id, code: bought.code, recipientEmail: bought.recipientEmail, amountCents: bought.amountCents, balanceCents: bought.balanceCents, activatedAt: bought.activatedAt },
      used: { id: used.id, code: used.code },
      present: presents,
      openedBy: { id: opener.id, email: opener.email },
      letterLost: letterLost(presents.sentAt),
    })
    .from(orders)
    .leftJoin(packs, eq(orders.packId, packs.id))
    .leftJoin(creators, eq(orders.creatorId, creators.id))
    .leftJoin(bought, eq(bought.orderId, orders.id))
    .leftJoin(used, eq(orders.giftCardId, used.id))
    .leftJoin(presents, eq(presents.orderId, orders.id))
    .leftJoin(opener, eq(presents.openedBy, opener.id))
    .leftJoin(mailLog, presentLetterLog);

/** Orders, newest first, by status and by e-mail (a present's receiver's too) or reference (contains, any case). One page plus whether there is more. */
export async function listOrders(db: Q, filter: Partial<OrderFilter> = {}) {
  const where: SQL[] = [];
  if (filter.status) where.push(eq(orders.status, filter.status));
  if (filter.q) {
    const like = containsPattern(filter.q);
    where.push(or(ilike(orders.email, like), ilike(orders.reference, like), ilike(presents.recipientEmail, like), ilike(opener.email, like))!);
  }
  const ofEmail = (email: SQL) => or(eq(orders.email, email), eq(presents.recipientEmail, email))!;
  if (filter.account) where.push(or(eq(orders.userId, filter.account), eq(presents.openedBy, filter.account), ofEmail(sql`(select ${users.email} from ${users} where ${users.id} = ${filter.account})`))!);
  if (filter.statement) where.push(ofEmail(sql`(select ${withdrawals.email} from ${withdrawals} where ${withdrawals.id} = ${filter.statement})`));
  const page = filter.page ?? 1;
  const rows = await selectOrders(db)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(ORDERS_PER_PAGE + 1)
    .offset((page - 1) * ORDERS_PER_PAGE);
  const shown = await withPacks(db, rows.slice(0, ORDERS_PER_PAGE));
  return { rows: await withAccounts(db, shown), more: rows.length > ORDERS_PER_PAGE, page };
}

export type ListedPack = { id: string; title: (typeof packs.$inferSelect)["title"]; slug: string };

/** Each order's packs: its own, or a bundle's three. */
async function withPacks<T extends { order: Order; packTitle: ListedPack["title"] | null; packSlug: string | null }>(db: Q, rows: T[]) {
  const bundles = await bundlePacksOf(db, rows.filter((r) => isBundleOrder(r.order)).map((r) => r.order.id));
  return rows.map(({ packTitle, packSlug, ...r }) => ({
    ...r,
    bundle: isBundleOrder(r.order),
    packs: r.order.packId ? [{ id: r.order.packId, title: packTitle ?? {}, slug: packSlug ?? "" }] : (bundles.get(r.order.id) ?? []).map(({ id, title, slug }) => ({ id, title, slug })),
  }));
}

/**
 * Each order with its account (as `orderOwner` finds it) and that account's hold on the order's pack, for the row that
 * opens in place: two queries for the whole page.
 */
async function withAccounts<T extends { order: Order; packs: ListedPack[] }>(db: Q, rows: T[]) {
  const ids = [...new Set(rows.flatMap((r) => (r.order.userId ? [r.order.userId] : [])))];
  const emails = [...new Set(rows.flatMap((r) => (r.order.userId ? [] : [r.order.email])))];
  const who = [...(ids.length ? [inArray(users.id, ids)] : []), ...(emails.length ? [inArray(users.email, emails)] : [])];
  const found = who.length ? await db.select({ id: users.id, email: users.email }).from(users).where(or(...who)) : [];
  const byId = new Map(found.map((u) => [u.id, u]));
  const byEmail = new Map(found.map((u) => [u.email, u]));
  const ownerOf = (o: Order) => (o.userId ? byId.get(o.userId) : byEmail.get(o.email)) ?? null;
  const owners = [...new Set(rows.flatMap((r) => ownerOf(r.order)?.id ?? []))];
  const packIds = [...new Set(rows.flatMap((r) => r.packs.map((p) => p.id)))];
  const held = owners.length && packIds.length
    ? await db
        .select({ userId: entitlements.userId, packId: entitlements.packId, source: entitlements.source, orderId: entitlements.orderId })
        .from(entitlements)
        .where(and(inArray(entitlements.userId, owners), inArray(entitlements.packId, packIds)))
    : [];
  const holds = new Map(held.map((e) => [`${e.userId}:${e.packId}`, e.source]));
  const opened = new Set(held.map((e) => e.orderId));
  const twice = await paidTwice(db);
  return rows.map((r) => {
    const owner = ownerOf(r.order);
    // On the account: every pack of the order is (the way the first one came, for the label).
    const all = owner ? r.packs.map((p) => holds.get(`${owner.id}:${p.id}`) ?? null) : [];
    return {
      ...r,
      owner,
      owned: all.length && all.every(Boolean) ? all[0] : null,
      /** The money came, but the packs did not open and have not been given by hand (`isShortOrder`). */
      unopened: isShortOrder(r.order) && !opened.has(r.order.id),
      /** The other orders that paid for the same pack. */
      alsoPaid: [...new Set(twice.filter((g) => g.includes(r.order.reference)).flat())].filter((ref) => ref !== r.order.reference),
    };
  });
}

export async function getOrder(db: Q, id: string) {
  const rows = await selectOrders(db)
    .where(eq(orders.id, id))
    .limit(1);
  if (!rows.length) return null;
  const [row] = await withAccounts(db, await withPacks(db, rows));
  return row;
}

/** Not a pack that came as somebody's present: refunding a purchase of the same pack leaves that one alone. */
const notAPresent = sql`not exists (select 1 from ${presents} where ${presents.orderId} = ${entitlements.orderId})`;

/** The account an order belongs to: its user, or (the account was made again) the user with its e-mail. */
async function orderOwner(db: Q, order: Pick<Order, "userId" | "email">) {
  const where = order.userId ? eq(users.id, order.userId) : eq(users.email, order.email);
  const [u] = await db.select({ id: users.id, email: users.email }).from(users).where(where).limit(1);
  return u ?? null;
}

/** Who opened the present an order bought. */
async function presentReceiver(db: Q, orderId: string) {
  const [u] = await db.select({ id: users.id, email: users.email }).from(presents).innerJoin(users, eq(presents.openedBy, users.id)).where(eq(presents.orderId, orderId)).limit(1);
  return u ?? null;
}

/** An order that opened packs: paid, its packs its own, and not left short by a gift card (`isShortOrder`). */
const openedPacks = and(eq(orders.status, "paid"), eq(orders.kind, "packs"), sql`not (${orders.giftCardId} is not null and ${orders.giftCardCents} = 0)`);

/** The same person's other paid orders with these packs, by pack: the money for them is still here. */
async function alsoPaidBy(db: Q, order: Pick<Order, "id">, owner: { id: string; email: string }, packIds: string[]) {
  const rows = await db
    .select({ id: orders.id, reference: orders.reference, own: orders.packId, bundled: orderPacks.packId })
    .from(orders)
    .leftJoin(orderPacks, eq(orderPacks.orderId, orders.id))
    .where(
      and(
        openedPacks,
        ne(orders.id, order.id),
        or(eq(orders.userId, owner.id), and(isNull(orders.userId), eq(orders.email, owner.email))),
        or(inArray(orders.packId, packIds), inArray(orderPacks.packId, packIds)),
      ),
    )
    .orderBy(asc(orders.createdAt));
  return new Map(rows.map((r) => [(r.own ?? r.bundled)!, { id: r.id, reference: r.reference }]));
}

/**
 * Packs one person has paid for more than once (two tabs, a slow bank and a second try, a bundle with a pack bought
 * alone meanwhile): one of the orders is to be refunded. The references oldest first.
 */
export async function paidTwice(db: Q): Promise<string[][]> {
  const who = sql`coalesce(${orders.userId}::text, ${orders.email})`;
  const pack = sql`coalesce(${orders.packId}, ${orderPacks.packId})`;
  const rows = await db
    // as one text: the driver hands a Postgres array over unread
    .select({ references: sql<string>`string_agg(${orders.reference}, ',' order by ${orders.createdAt}, ${orders.id})` })
    .from(orders)
    .leftJoin(orderPacks, eq(orderPacks.orderId, orders.id))
    .where(and(openedPacks, sql`${pack} is not null`))
    .groupBy(who, pack)
    .having(sql`count(*) > 1`);
  // two bundles of the same three are one double payment, not three
  return [...new Set(rows.map((r) => r.references))].map((x) => x.split(","));
}

/** An unpaid order closes by itself within the hour (Montonio's half an hour and its notice); after that it is worth a look. */
export const STUCK_MINUTES = 60;

/** The orders the owner has to look at: still waiting after an hour, paid without anything opened, paid twice. */
export async function ordersToLook(db: Q, now = new Date()) {
  const since = new Date(now.getTime() - STUCK_MINUTES * 60_000).toISOString();
  const [[stuck], unopened, twice] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(eq(orders.status, "pending"), sql`${orders.createdAt} < ${since}::timestamptz`)),
    // the gift card did not cover its part (isShortOrder), and nothing has been given by hand yet
    db
      .select({ reference: orders.reference })
      .from(orders)
      .where(and(eq(orders.status, "paid"), isNotNull(orders.giftCardId), eq(orders.giftCardCents, 0), sql`not exists (select 1 from ${entitlements} where ${entitlements.orderId} = ${orders.id})`))
      .orderBy(asc(orders.createdAt)),
    paidTwice(db),
  ]);
  return { stuck: stuck.n, unopened: unopened.map((o) => o.reference), twice };
}

/**
 * Marks a paid order refunded and takes the pack away again: the entitlement this order (or a purchase) gave, unless another
 * paid order of theirs has the same pack (they paid twice and one is refunded). A pack
 * the admin gave by hand stays. What a gift card paid goes back on it, and a gift card the order bought stops working.
 * A present stops too: its link, and the packs or the gift card it gave whoever opened it. A buyer's "Taganen
 * lepingust" about this order is answered with it (withdrawals.ts).
 * The money itself is refunded in Montonio.
 */
export async function refundOrder(db: Q, orderId: string, now = new Date()): Promise<FormResult<{ removed: boolean }>> {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update").limit(1);
    if (!order) return fail({ _: "Tellimust ei leitud." });
    if (order.status !== "paid") return fail({ _: "Tagastatuks saab märkida ainult makstud tellimuse." });
    await tx.update(orders).set({ status: "refunded", updatedAt: now }).where(eq(orders.id, orderId));
    let removed = false;
    let paidElsewhere: string[] = [];
    // a present's packs are its receiver's, whoever paid
    const owner = order.kind === "present" ? await presentReceiver(tx, order.id) : await orderOwner(tx, order);
    if (owner) await lockBuyer(tx, owner.id);
    const packIds = await packIdsOfOrder(tx, order);
    // a pack the same person has paid for with another order too stays, as that order's
    const keep = async () => {
      const others = await alsoPaidBy(tx, order, owner!, packIds);
      const kept: string[] = [];
      for (const [packId, other] of others) {
        const moved = await pg(tx)
          .update(entitlements)
          .set({ orderId: other.id })
          .where(and(eq(entitlements.userId, owner!.id), eq(entitlements.packId, packId), eq(entitlements.orderId, order.id)))
          .returning({ packId: entitlements.packId });
        if (moved.length || order.kind !== "present") kept.push(other.reference);
      }
      paidElsewhere = [...new Set(kept)];
      return others;
    };
    if (order.kind === "present" && owner && packIds.length) await keep();
    const present = order.kind === "present" ? await voidPresentOfOrder(tx, order.id, now) : null;
    // the buyer of a present may well have the same pack: that one is their own purchase
    if (order.kind !== "present" && owner && packIds.length) {
      // an order paid without its gift card's part opened nothing, so only what it was given by hand goes
      const short = isShortOrder(order);
      const others = short ? new Map<string, never>() : await keep();
      const gone = await pg(tx)
        .delete(entitlements)
        .where(
          and(
            eq(entitlements.userId, owner.id),
            inArray(entitlements.packId, packIds.filter((id) => !others.has(id))),
            short ? eq(entitlements.orderId, order.id) : or(eq(entitlements.orderId, order.id), and(eq(entitlements.source, "purchase"), notAPresent)),
          ),
        )
        .returning({ packId: entitlements.packId });
      removed = gone.length > 0;
    }
    const back = await returnToCard(tx, order.id, now);
    const what = present
      ? present.opened
        ? ", saajalt võeti ära kõik, mis ta kingitusest sai"
        : ", kingituse link enam ei tööta"
      : removed
        ? packIds.length > 1
          ? ", pakid võeti ära"
          : ", pakk võeti ära"
        : "";
    const stopped = order.kind === "packs" ? null : await voidCardOfOrder(tx, order.id, now);
    await closeWithdrawalsOf(tx, order.id, now);
    const said = [
      `Märgitud tagastatuks${what}.`,
      paidElsewhere.length ? `Sama pakk on makstud ka tellimusega ${paidElsewhere.join(", ")}, seepärast jäi see kontole alles.` : "",
      back ? `Kinkekaardile läks tagasi ${formatPrice(back.cents, "et")}.` : "",
      back && back.card !== "live" ? `See kaart aga enam ei kehti (${back.card === "void" ? "tühistatud" : "aegunud"}): kingi ostjale uus, Kinkekaardid, „+ Kingi kaart“.` : "",
      stopped ? "Kinkekaart enam ei kehti." : "",
      stopped?.spentCents ? `Sellest oli juba kasutatud ${formatPrice(stopped.spentCents, "et")}.` : "",
    ];
    return { ok: true as const, value: { removed }, message: said.filter(Boolean).join(" ") };
  });
}

/** Gives the order's pack to the order's account by hand (source "admin"), e.g. when a payment arrived but the order did not update. */
export async function grantOrderPack(db: Q, orderId: string): Promise<FormResult> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!order) return fail({ _: "Tellimust ei leitud." });
  if (order.kind === "gift_card") return fail({ _: "Kinkekaarti ei saa kontole anda. Ava Kinkekaardid ja saada selle kiri uuesti." });
  if (order.kind === "present") return fail({ _: "Kingituse saab saaja, mitte ostja. Saada kiri uuesti või anna saajale link." });
  const owner = await orderOwner(db, order);
  if (!owner) return fail({ _: "Selle tellimuse e-postiga kontot ei ole. Pakki saab anda, kui inimene on sisse loginud." });
  const packIds = await packIdsOfOrder(db, order);
  for (const packId of packIds) await grantPack(db, owner.id, packId, "admin", order.id);
  return { ok: true, value: undefined, message: packIds.length > 1 ? "Pakid antud." : "Pakk antud." };
}

/** Counts per status (for the filter chips). */
export async function orderStatusCounts(db: Q): Promise<Record<OrderStatus, number>> {
  const rows = await db.select({ status: orders.status, n: sql<number>`count(*)::int` }).from(orders).groupBy(orders.status);
  const out = { pending: 0, paid: 0, failed: 0, cancelled: 0, refunded: 0 } as Record<OrderStatus, number>;
  for (const r of rows) out[r.status] = r.n;
  return out;
}

/**
 * What can be put right on a present that nobody has opened: a mistyped address, or one for a present that had none. Its
 * letter can then be sent. If one may have gone to the old address, the present gets a new link: whoever has that letter
 * must not be able to open it. The buyer finds the new link on their order's page.
 */
export async function savePresentReceiver(db: Q, presentId: string, input: Record<string, unknown>): Promise<FormResult> {
  const recipientEmail = normalizeEmail(cleanText(input.recipientEmail));
  if (!isEmail(recipientEmail)) return fail({ recipientEmail: "Kirjuta saaja e-posti aadress, nt nimi@näide.ee." });
  return pg(db).transaction(async (tx): Promise<FormResult> => {
    // locked before the log is read: a letter on its way right now is either in the log already, or waits and reads the new address
    const [present] = await tx.select().from(presents).where(eq(presents.id, presentId)).for("update");
    if (!present || present.openedAt) return fail({ _: "Kingitus on juba avatud." });
    if (present.recipientEmail === recipientEmail) return { ok: true, value: undefined };
    const key = presentMailKey(present.id);
    const tried = await tx.select({ id: mailLog.id }).from(mailLog).where(or(eq(mailLog.key, key), like(mailLog.key, `${key}:%`))).limit(1);
    const gone = !!present.recipientEmail && (!!present.sentAt || tried.length > 0);
    // the old letter keeps its place in the log under another name, so the new address gets one of its own
    if (gone) await tx.update(mailLog).set({ key: `${key}:${crypto.randomUUID()}` }).where(eq(mailLog.key, key));
    await tx
      .update(presents)
      .set({ recipientEmail, ...(gone ? { token: newPresentToken(), sentAt: null } : {}) })
      .where(eq(presents.id, present.id));
    return { ok: true, value: undefined };
  });
}
