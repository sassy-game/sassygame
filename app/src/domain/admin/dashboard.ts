import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import type { Q } from "@/db/client";
import { cards, orders, packs, pages, posts, users } from "@/db/schema";
import type { I18n } from "@/i18n/field";
import { LOCALES } from "@/i18n/config";
import { PAGE_KEYS, PAGE_LABEL, type PageKey } from "./pages";
import { failedLetters, lostLetters, type LostLetter } from "./letters";
import { ordersToLook } from "./orders";
import { tallinnDateString, tallinnMonth, tallinnMonthRange, tallinnTime } from "./form";
import { waitingWithdrawals } from "./withdrawals";

// Ülevaade (docs/design/admin.md 6.1): four figures, what needs attention, the latest orders, what was edited last and
// the sales of the last 14 days. Days and months are Tallinn's. Sales are money that came in: a gift card counts when it is
// bought, and what it later pays for does not count again.

const DAY_MS = 86_400_000;
const paidTime = sql`coalesce(${orders.paidAt}, ${orders.createdAt})`;

/** The Tallinn day "2026-11-29" `back` days before the one of `now`. */
function dayBefore(now: Date, back: number) {
  const [y, m, d] = tallinnDateString(now).split("-").map(Number);
  return tallinnDateString(new Date(Date.UTC(y, m - 1, d - back, 12)));
}
const dayStart = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return tallinnTime(y, m, d);
};

async function paidBetween(db: Q, start: Date, end?: Date) {
  const where: SQL[] = [eq(orders.status, "paid"), sql`${paidTime} >= ${start.toISOString()}::timestamptz`];
  if (end) where.push(sql`${paidTime} < ${end.toISOString()}::timestamptz`);
  const [r] = await db
    .select({ n: sql<number>`count(*)::int`, cents: sql<number>`coalesce(sum(${orders.amountCents}), 0)::int` })
    .from(orders)
    .where(and(...where));
  return r;
}

/** A card's text in `l` is missing (the same rule as the card table's "Tõlge puudu"). */
function missingIn(l: string): SQL {
  const t = (col: typeof cards.body, lang: string) => sql`btrim(coalesce(${col}->>${lang}, ''))`;
  return sql`(case when ${cards.type} = 'choice' then ${t(cards.optionA, l)} = '' or ${t(cards.optionB, l)} = ''
    else ${t(cards.body, l)} = '' or (${cards.type} = 'guess' and ${t(cards.optionA, "et")} <> '' and (${t(cards.optionA, l)} = '' or ${t(cards.optionB, l)} = '')) end)`;
}

export type Attention =
  /** `due`: the first day some of their money must be back. */
  | { kind: "withdrawals"; count: number; due: Date | null }
  /** Paid, but nothing opened: the gift card that was to pay the rest had run out. */
  | { kind: "unopened"; reference: string }
  /** The same person paid for the same pack with each of these. */
  | { kind: "twice"; references: string[] }
  | { kind: "stuck"; count: number }
  /** A gift card's or a present's letter that never went out. */
  | LostLetter
  /** Confirmations of a withdrawal, and buyers' letters about their purchase, that did not go out. */
  | { kind: "confirmations"; count: number }
  | { kind: "buyerLetters"; references: string[] }
  | { kind: "translations"; packId: string; title: I18n; cardId: string; count: number }
  | { kind: "draft"; packId: string; title: I18n; updatedAt: Date }
  | { kind: "page"; key: PageKey; label: string; missing: string };

export async function dashboard(db: Q, now = new Date()) {
  const month = tallinnMonth(now);
  const { start: monthStart, end: monthEnd } = tallinnMonthRange(month);
  const today = dayBefore(now, 0);
  const first = dayBefore(now, 13);
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);

  const [todaySales, monthSales, [people], [published], drafts, untranslated, look, lost, legal, latest, byDay, recent, leaving, failed] = await Promise.all([
    paidBetween(db, dayStart(today)),
    paidBetween(db, monthStart, monthEnd),
    db
      .select({ n: sql<number>`count(*)::int`, week: sql<number>`(count(*) filter (where ${users.createdAt} >= ${weekAgo.toISOString()}::timestamptz))::int` })
      .from(users),
    db.select({ n: sql<number>`count(*)::int` }).from(packs).where(eq(packs.status, "published")),
    db.select({ id: packs.id, title: packs.title, updatedAt: packs.updatedAt }).from(packs).where(eq(packs.status, "draft")).orderBy(desc(packs.updatedAt)),
    db
      .select({ packId: cards.packId, cardId: cards.id, title: packs.title })
      .from(cards)
      .innerJoin(packs, eq(cards.packId, packs.id))
      .where(and(eq(packs.status, "published"), sql`(${missingIn("en")} or ${missingIn("ru")})`))
      .orderBy(asc(packs.position), asc(cards.position), asc(cards.id)),
    ordersToLook(db, now),
    lostLetters(db, now),
    db.select({ key: pages.key, title: pages.title, body: pages.body }).from(pages),
    db
      .select({ order: orders, packTitle: packs.title })
      .from(orders)
      .leftJoin(packs, eq(orders.packId, packs.id))
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(5),
    db
      .select({
        day: sql<string>`to_char(${paidTime} at time zone 'Europe/Tallinn', 'YYYY-MM-DD')`,
        cents: sql<number>`sum(${orders.amountCents})::int`,
        n: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(and(eq(orders.status, "paid"), sql`${paidTime} >= ${dayStart(first).toISOString()}::timestamptz`))
      .groupBy(sql`1`),
    recentlyEdited(db),
    waitingWithdrawals(db),
    failedLetters(db, now),
  ]);

  const attention: Attention[] = [];
  // people and their money first (the law sets a withdrawal's day), then the work that can wait
  if (leaving.count) attention.push({ kind: "withdrawals", ...leaving });
  for (const reference of look.unopened) attention.push({ kind: "unopened", reference });
  for (const references of look.twice) attention.push({ kind: "twice", references });
  attention.push(...lost);
  if (failed.withdrawals) attention.push({ kind: "confirmations", count: failed.withdrawals });
  if (failed.orders.length) attention.push({ kind: "buyerLetters", references: failed.orders });
  if (look.stuck) attention.push({ kind: "stuck", count: look.stuck });
  const seen = new Map<string, Extract<Attention, { kind: "translations" }>>();
  for (const c of untranslated) {
    const had = seen.get(c.packId);
    if (had) had.count++;
    else {
      const item = { kind: "translations" as const, packId: c.packId, title: c.title, cardId: c.cardId, count: 1 };
      seen.set(c.packId, item);
      attention.push(item);
    }
  }
  for (const d of drafts) attention.push({ kind: "draft", packId: d.id, title: d.title, updatedAt: d.updatedAt });
  for (const key of PAGE_KEYS) {
    const p = legal.find((x) => x.key === key);
    const missing = LOCALES.filter((l) => !p?.title[l]?.trim() || !p?.body[l]?.trim()).map((l) => l.toUpperCase());
    if (missing.length) attention.push({ kind: "page", key, label: PAGE_LABEL[key], missing: missing.join(", ") });
  }

  const sums = new Map(byDay.map((d) => [d.day, d]));
  const days = Array.from({ length: 14 }, (_, i) => {
    const day = dayBefore(now, 13 - i);
    return { day, cents: sums.get(day)?.cents ?? 0, orders: sums.get(day)?.n ?? 0 };
  });

  return {
    month,
    today: { cents: todaySales.cents, orders: todaySales.n },
    monthSales: { cents: monthSales.cents, orders: monthSales.n },
    users: { total: people.n, week: people.week },
    packs: { published: published.n, drafts: drafts.length },
    attention,
    latest,
    days,
    recent,
  };
}

export type Recent = { kind: "pack" | "post" | "page"; href: string; title: string; updatedAt: Date };

/** The three records edited last, of any kind: packs, articles, legal pages. */
async function recentlyEdited(db: Q): Promise<Recent[]> {
  const [p, a, l] = await Promise.all([
    db.select({ id: packs.id, title: packs.title, updatedAt: packs.updatedAt }).from(packs).orderBy(desc(packs.updatedAt)).limit(3),
    db.select({ id: posts.id, title: posts.title, updatedAt: posts.updatedAt }).from(posts).orderBy(desc(posts.updatedAt)).limit(3),
    db.select({ key: pages.key, updatedAt: pages.updatedAt }).from(pages).orderBy(desc(pages.updatedAt)).limit(3),
  ]);
  return [
    ...p.map((x) => ({ kind: "pack" as const, href: `/admin/packs/${x.id}`, title: x.title.et?.trim() || "Nimetu pakk", updatedAt: x.updatedAt })),
    ...a.map((x) => ({ kind: "post" as const, href: `/admin/posts/${x.id}`, title: x.title.et?.trim() || "Nimetu artikkel", updatedAt: x.updatedAt })),
    ...l.map((x) => ({ kind: "page" as const, href: `/admin/pages/${x.key}`, title: PAGE_LABEL[x.key as PageKey] ?? x.key, updatedAt: x.updatedAt })),
  ]
    .sort((x, y) => y.updatedAt.getTime() - x.updatedAt.getTime())
    .slice(0, 3);
}

/** The numbers beside the admin's navigation: packs and articles in total, orders to look at (`ordersToLook`), withdrawals not dealt with. */
export async function navCounts(db: Q, now = new Date()) {
  const [[p], [a], look, leaving] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(packs),
    db.select({ n: sql<number>`count(*)::int` }).from(posts),
    ordersToLook(db, now),
    waitingWithdrawals(db),
  ]);
  return { packs: p.n, posts: a.n, stuckOrders: look.stuck + look.unopened.length + look.twice.length, withdrawals: leaving.count };
}
