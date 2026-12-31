import { and, asc, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { giftCards, mailLog, orderPacks, orders, packs, presents, withdrawals } from "@/db/schema";
import { pg } from "@/domain/admin/db";
import { loadBundleSettings } from "@/domain/bundle";
import { WORLD_OF_KIND, WORLDS } from "@/domain/game-kinds";
import { giftCardOfOrder, giftMailKey, type GiftCard } from "@/domain/gift-cards";
import { loadMailSettings, MAIL_ATTEMPTS, parseMailSettings, type MailSettings } from "@/domain/mails";
import { isBundleOrder, isShortOrder, type Order } from "@/domain/orders";
import { presentMailKey, presentOfOrder, presentState, type Present } from "@/domain/presents";
import { isBuyers } from "@/domain/withdrawals";
import { isLocale, type Locale } from "@/i18n/config";
import { serverEnv } from "../env";
import { logFailure } from "../log";
import { allow, LIMITS } from "../ratelimit";
import { sendMail, type Mail, type MailOptions, type MailResult, type MailShare } from "../mail";
import type { Letter } from "./layout";
import { giftBoughtLetter, giftLetter, loginLetter, orderLetter, presentBoughtLetter, presentLetter, replyTo, withdrawalLetter, type LetterPack } from "./letters";

// Sending the shop's own letters. A letter must never break a purchase: everything here answers with a result and logs
// its failures; a purchase letter that did not go out is tried again by the daily mail run (api/cron/mail).

export type Send = (db: Q, mail: Mail, opts?: MailOptions) => Promise<MailResult>;
export type Sent = "sent" | "already" | "failed" | "skipped" | "held";

/** A letter is tried this many times in all. */
export const MAX_ATTEMPTS = MAIL_ATTEMPTS;
/** A "sending" row older than this belongs to a request that died: another may take it over. */
const STUCK_MS = 10 * 60_000;

/** Takes the letter `key` for this call, or null when it went out already, is on its way, or was tried too often. */
async function claim(db: Q, key: string, kind: string, now: Date): Promise<string | null> {
  const stuck = new Date(now.getTime() - STUCK_MS);
  const rows = await pg(db)
    .insert(mailLog)
    .values({ key, kind, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: mailLog.key,
      set: { status: "sending", attempts: sql`${mailLog.attempts} + 1`, updatedAt: now },
      setWhere: and(lt(mailLog.attempts, MAX_ATTEMPTS), or(eq(mailLog.status, "failed"), and(eq(mailLog.status, "sending"), lt(mailLog.updatedAt, stuck)))),
    })
    .returning({ id: mailLog.id });
  return rows[0]?.id ?? null;
}

/**
 * Sends the letter `key` at most once. `build` makes it only when it is this call's to send; null = there is nothing to
 * send after all. A letter held back by the day's limit is forgotten again, so the next run finds it.
 */
export async function sendOnce(
  db: Q,
  // perRow: once per row of the log, not per key for the mail service too (the same key can later stand for another letter)
  opts: { key: string; kind: string; share?: MailShare; send?: Send; now?: Date; perRow?: boolean },
  build: () => Promise<Mail | null>,
): Promise<Sent> {
  const now = opts.now ?? new Date();
  const id = await claim(db, opts.key, opts.kind, now);
  if (!id) return "already";
  const finish = (status: "sent" | "failed" | "skipped") =>
    db.update(mailLog).set({ status, updatedAt: now, ...(status === "sent" ? { sentAt: now } : {}) }).where(eq(mailLog.id, id));
  try {
    const mail = await build();
    if (!mail) {
      await finish("skipped");
      return "skipped";
    }
    const r = await (opts.send ?? sendMail)(db, mail, { key: opts.perRow ? `${opts.key}:${id}` : opts.key, share: opts.share });
    if (r.ok) {
      await finish("sent");
      return "sent";
    }
    if (r.reason === "daily_cap") {
      await db.delete(mailLog).where(eq(mailLog.id, id));
      return "held";
    }
    // no mail key (local development): not a failure to try again later
    await finish(r.reason === "not_configured" ? "skipped" : "failed");
    return r.reason === "not_configured" ? "skipped" : "failed";
  } catch (e) {
    logFailure(`[mails] ${opts.kind}`, e);
    await finish("failed").catch(() => {});
    return "failed";
  }
}

export const context = (settings: MailSettings) => ({ settings, site: serverEnv().SITE_URL });
export const addressed = (to: string, letter: Letter, settings: MailSettings): Mail => ({ to, ...letter, replyTo: replyTo(settings) });

/** The sign-in letter. Its words come from the admin; if they cannot be read, the default ones go out: a code cannot wait. */
export async function sendLoginMail(db: Q, d: { to: string; locale: Locale; link: string | null; code: string }, send: Send = sendMail): Promise<MailResult> {
  let settings = parseMailSettings(null, null);
  try {
    settings = await loadMailSettings(db);
  } catch (e) {
    logFailure("[mails] the letters' words could not be read", e);
  }
  const r = await send(db, addressed(d.to, loginLetter(context(settings), d.locale, d), settings), { share: "login" });
  // only for the owner's count of letters; no address with it
  if (r.ok) {
    try {
      await db.insert(mailLog).values({ key: `login:${crypto.randomUUID()}`, kind: "login", status: "sent", sentAt: new Date() });
    } catch (e) {
      logFailure("[mails] a sign-in letter was not counted", e);
    }
  }
  return r;
}

export const packColumns = { slug: packs.slug, kind: packs.kind, title: packs.title, coverKey: packs.coverKey };

/** The order's packs as a letter shows them; a bundle's three in world order. */
export async function letterPacks(db: Q, order: Pick<Order, "id" | "packId">): Promise<LetterPack[]> {
  if (order.packId) return db.select(packColumns).from(packs).where(eq(packs.id, order.packId)).limit(1);
  const rows = await db.select(packColumns).from(orderPacks).innerJoin(packs, eq(orderPacks.packId, packs.id)).where(eq(orderPacks.orderId, order.id));
  const rank = (p: LetterPack) => WORLDS.indexOf(WORLD_OF_KIND[p.kind]);
  return rows.sort((a, b) => rank(a) - rank(b));
}

export const localeOf = (v: string): Locale => (isLocale(v) ? v : "et");

/** The purchase letter of a paid order, once. Safe to call from every door a payment comes in by. */
export async function sendOrderMail(db: Q, orderId: string, send?: Send, now = new Date()): Promise<Sent> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  // a short order opened nothing: its letter would say the pack is theirs
  if (!order || order.status !== "paid" || isShortOrder(order)) return "skipped";
  const locale = localeOf(order.locale);
  const key = `order:${order.id}`;
  if (order.kind === "gift_card") {
    return sendOnce(db, { key, kind: "giftBought", send, now }, async () => {
      const [settings, card] = await Promise.all([loadMailSettings(db), giftCardOfOrder(db, order.id)]);
      return card && addressed(order.email, giftBoughtLetter(context(settings), locale, { order, card }), settings);
    });
  }
  const bundle = isBundleOrder(order);
  if (order.kind === "present") {
    return sendOnce(db, { key, kind: "presentBought", send, now }, async () => {
      const [settings, present, list] = await Promise.all([loadMailSettings(db), presentOfOrder(db, order.id), letterPacks(db, order)]);
      const bundleTitle = bundle ? (await loadBundleSettings(db)).title : null;
      return present && addressed(order.email, presentBoughtLetter(context(settings), locale, { order, present, packs: list, bundleTitle }), settings);
    });
  }
  return sendOnce(db, { key, kind: bundle ? "bundle" : "order", send, now }, async () => {
    const [settings, list] = await Promise.all([loadMailSettings(db), letterPacks(db, order)]);
    const bundleTitle = bundle ? (await loadBundleSettings(db)).title : null;
    return addressed(order.email, orderLetter(context(settings), locale, { order, packs: list, bundleTitle }), settings);
  });
}

/** Does this card's letter go out now: it works, it has not gone, and its day has come? */
const giftDue = (c: GiftCard, now: Date) => !!c.activatedAt && !c.voidedAt && !c.sentAt && (!c.sendAt || c.sendAt <= now);

/**
 * The gift card's letter, to the person it is for: once, on its day. `again` (the owner asked) sends it whatever went
 * out before; a card that does not work any more is never sent.
 */
export async function sendGiftMail(db: Q, cardId: string, send?: Send, now = new Date(), again = false): Promise<Sent> {
  const [card] = await db.select().from(giftCards).where(eq(giftCards.id, cardId)).limit(1);
  if (!card || !(again ? card.activatedAt && !card.voidedAt : giftDue(card, now))) return "skipped";
  const key = giftMailKey(card.id);
  let code = card.code;
  const sent = await sendOnce(db, { key: again ? `${key}:${crypto.randomUUID()}` : key, kind: "gift", send, now, perRow: true }, async () => {
    // read again now that the log has this letter: the address, and with it the code, may just have been put right (saveGiftCard)
    const [fresh] = await db.select().from(giftCards).where(eq(giftCards.id, card.id)).for("share");
    if (!fresh || fresh.voidedAt) return null;
    code = fresh.code;
    const settings = await loadMailSettings(db);
    return addressed(fresh.recipientEmail, giftLetter(context(settings), localeOf(fresh.locale), fresh), settings);
  });
  // only while that letter's code is still the card's
  if (sent === "sent") await db.update(giftCards).set({ sentAt: now }).where(and(eq(giftCards.id, card.id), eq(giftCards.code, code)));
  return sent;
}

/** Can this present's letter go to its receiver: there is an address, it is paid for, and nobody has opened it (or can no longer)? */
export const presentSendable = (p: Present, now = new Date()) => !!p.recipientEmail && !!p.activatedAt && presentState(p, now) === "ready";

/**
 * A present's letter, to the person it is for: once, on its day; none if the link was passed on and opened before that.
 * `again` (the owner asked) sends it whatever went out before, as long as the present still waits.
 */
export async function sendPresentMail(db: Q, presentId: string, send?: Send, now = new Date(), again = false): Promise<Sent> {
  const [present] = await db.select().from(presents).where(eq(presents.id, presentId)).limit(1);
  if (!present || !presentSendable(present, now)) return "skipped";
  if (!again && (present.sentAt || (present.sendAt && present.sendAt > now))) return "skipped";
  const key = presentMailKey(present.id);
  let token = present.token;
  const sent = await sendOnce(db, { key: again ? `${key}:${crypto.randomUUID()}` : key, kind: "present", send, now, perRow: true }, async () => {
    // read again now that the log has this letter: the address may just have been put right (savePresentReceiver)
    const [fresh] = await db.select().from(presents).where(eq(presents.id, present.id)).for("share");
    if (!fresh || !presentSendable(fresh, now)) return null;
    token = fresh.token;
    const [settings, [order]] = await Promise.all([loadMailSettings(db), db.select().from(orders).where(eq(orders.id, fresh.orderId)).limit(1)]);
    return addressed(fresh.recipientEmail!, presentLetter(context(settings), localeOf(fresh.locale), { present: fresh, packs: await letterPacks(db, order) }), settings);
  });
  // only while that letter's link is still the present's
  if (sent === "sent") await db.update(presents).set({ sentAt: now }).where(and(eq(presents.id, present.id), eq(presents.token, token)));
  return sent;
}

/** Every letter a paid order brings: the buyer's, and a gift card's or a present's own when it goes out at once. */
export async function sendPaidMails(db: Q, orderId: string, send?: Send, now = new Date()): Promise<void> {
  await sendOrderMail(db, orderId, send, now);
  const present = await presentOfOrder(db, orderId);
  if (present) await sendPresentMail(db, present.id, send, now);
  const card = await giftCardOfOrder(db, orderId);
  if (card) await sendGiftMail(db, card.id, send, now);
}

/** Read in one morning, more than a day's limit lets out: a busy day (Valentine's) leaves nobody waiting for the next. */
const DUE_RUN = 300;

/** Sends each in turn, and stops when the day's limit is reached: the rest would only be held back too. */
async function sendEach(ids: { id: string }[], one: (id: string) => Promise<Sent>): Promise<number> {
  let n = 0;
  for (const { id } of ids) {
    const sent = await one(id);
    if (sent === "held") break;
    if (sent === "sent") n += 1;
  }
  return n;
}

/** The morning run: gift cards whose day it is, and those whose letter did not go out when it should have. The longest waiting first. */
export async function sendDueGiftMails(db: Q, send?: Send, now = new Date()): Promise<number> {
  const due = await db
    .select({ id: giftCards.id })
    .from(giftCards)
    .leftJoin(mailLog, eq(mailLog.key, sql`'gift:' || ${giftCards.id}::text`))
    .where(
      and(
        isNotNull(giftCards.activatedAt),
        isNull(giftCards.voidedAt),
        isNull(giftCards.sentAt),
        or(isNull(giftCards.sendAt), lte(giftCards.sendAt, now)),
        or(isNull(mailLog.id), and(inArray(mailLog.status, ["failed", "sending"]), lt(mailLog.attempts, MAX_ATTEMPTS))),
      ),
    )
    .orderBy(sql`coalesce(${giftCards.sendAt}, ${giftCards.createdAt})`)
    .limit(DUE_RUN);
  return sendEach(due, (id) => sendGiftMail(db, id, send, now));
}

/** The same for presents. */
export async function sendDuePresentMails(db: Q, send?: Send, now = new Date()): Promise<number> {
  const due = await db
    .select({ id: presents.id })
    .from(presents)
    .leftJoin(mailLog, eq(mailLog.key, sql`'present:' || ${presents.id}::text`))
    .where(
      and(
        isNotNull(presents.recipientEmail),
        isNotNull(presents.activatedAt),
        isNull(presents.voidedAt),
        isNull(presents.openedAt),
        isNull(presents.sentAt),
        gt(presents.expiresAt, now),
        or(isNull(presents.sendAt), lte(presents.sendAt, now)),
        or(isNull(mailLog.id), and(inArray(mailLog.status, ["failed", "sending"]), lt(mailLog.attempts, MAX_ATTEMPTS))),
      ),
    )
    .orderBy(sql`coalesce(${presents.sendAt}, ${presents.createdAt})`)
    .limit(DUE_RUN);
  return sendEach(due, (id) => sendPresentMail(db, id, send, now));
}

const RETRY_DAYS = 3;

/**
 * The daily run's safety net: paid orders of the last three days whose letter never went out (the request died, or
 * Resend did not answer). Packs only with the checkout's tick: older orders are from before the letters.
 */
export async function sendMissedOrderMails(db: Q, send?: Send, now = new Date()): Promise<number> {
  const since = new Date(now.getTime() - RETRY_DAYS * 86_400_000);
  const missed = await db
    .select({ id: orders.id })
    .from(orders)
    .leftJoin(mailLog, eq(mailLog.key, sql`'order:' || ${orders.id}::text`))
    .where(and(eq(orders.status, "paid"), gte(orders.paidAt, since), or(isNotNull(orders.immediateAccessAt), inArray(orders.kind, ["gift_card", "present"])), or(isNull(mailLog.id), inArray(mailLog.status, ["failed", "sending"]))))
    .limit(50);
  let n = 0;
  for (const o of missed) if ((await sendOrderMail(db, o.id, send, now)) === "sent") n += 1;
  return n;
}

/**
 * The confirmation of a withdrawal, once, to the address the buyer gave. Anyone can write any address there, so only one
 * that paid for the order named takes a purchase letter's share of the day; any other has a smaller share. Either gets a
 * few a day at most ("held": the rest wait for a later morning).
 */
export async function sendWithdrawalMail(db: Q, withdrawalId: string, send?: Send, now = new Date()): Promise<Sent> {
  const [w] = await db.select().from(withdrawals).where(eq(withdrawals.id, withdrawalId)).limit(1);
  if (!w) return "skipped";
  if (w.confirmedAt) return "already";
  const buyers = await isBuyers(db, w);
  if (!(await allow(db, buyers ? "withdrawBuyer" : "withdrawEmail", w.email, { hash: true }))) return "held";
  const share = buyers ? undefined : "withdrawal";
  const sent = await sendOnce(db, { key: `withdrawal:${w.id}`, kind: "withdrawal", share, send, now }, async () => {
    const settings = await loadMailSettings(db);
    return addressed(w.email, withdrawalLetter(context(settings), localeOf(w.locale), w), settings);
  });
  if (sent === "sent") await db.update(withdrawals).set({ confirmedAt: now }).where(eq(withdrawals.id, w.id));
  return sent;
}

/** Long enough for any row of letters over the day's limit, and well inside the time the log of letters is kept. */
const CONFIRM_DAYS = 30;
/** So many go in one morning, of so many looked at: one that must wait takes nobody's place. */
const CONFIRM_RUN = { sent: 50, read: 200 };

/**
 * The morning run: confirmations that did not go out when the statement came, those to the order's own address first and
 * for each address no more than may go in a day, so a flood to one holds up nobody else's. The law wants every one of
 * them to go.
 */
export async function sendMissedWithdrawalMails(db: Q, send?: Send, now = new Date()): Promise<number> {
  const since = new Date(now.getTime() - CONFIRM_DAYS * 86_400_000);
  const stranger = sql<boolean>`${orders.id} is null`;
  const waiting = db
    .select({
      id: withdrawals.id,
      createdAt: withdrawals.createdAt,
      stranger: stranger.as("stranger"),
      turn: sql<number>`row_number() over (partition by ${withdrawals.email}, ${stranger} order by ${withdrawals.createdAt})`.as("turn"),
    })
    .from(withdrawals)
    .leftJoin(mailLog, eq(mailLog.key, sql`'withdrawal:' || ${withdrawals.id}::text`))
    .leftJoin(orders, and(eq(orders.id, withdrawals.orderId), eq(orders.email, withdrawals.email), isNotNull(orders.paidAt)))
    .where(and(isNull(withdrawals.confirmedAt), gte(withdrawals.createdAt, since), or(isNull(mailLog.id), and(inArray(mailLog.status, ["failed", "sending"]), lt(mailLog.attempts, MAX_ATTEMPTS)))))
    .as("waiting");
  const missed = await db
    .select({ id: waiting.id })
    .from(waiting)
    .where(lte(waiting.turn, LIMITS.withdrawEmail[0]))
    .orderBy(asc(waiting.stranger), asc(waiting.createdAt))
    .limit(CONFIRM_RUN.read);
  let n = 0;
  for (const w of missed) {
    if (n >= CONFIRM_RUN.sent) break;
    if ((await sendWithdrawalMail(db, w.id, send, now)) === "sent") n += 1;
  }
  return n;
}

const LOG_DAYS = 400;

/** Old rows of the send log: nothing is sent again after so long, and the admin counts 30 days. */
export async function sweepMailLog(db: Q, now = new Date()): Promise<number> {
  const old = new Date(now.getTime() - LOG_DAYS * 86_400_000);
  return (await pg(db).delete(mailLog).where(lt(mailLog.createdAt, old)).returning({ id: mailLog.id })).length;
}
