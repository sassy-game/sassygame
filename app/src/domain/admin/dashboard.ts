import { and, asc, desc, eq, isNotNull, or, sql, type SQL } from "drizzle-orm";
import type { Q } from "@/db/client";
import { cards, entitlements, orders, packs, pages, posts, users } from "@/db/schema";
import type { I18n } from "@/i18n/field";
import { LOCALES } from "@/i18n/config";
import { PAGE_KEYS, PAGE_LABEL, type PageKey } from "./pages";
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
  | { kind: "translations"; packId: string; title: I18n; cardId: string; count: number }
  | { kind: "draft"; packId: string; title: I18n; updatedAt: Date }
  | { kind: "stuck"; count: number }
  | { kind: "page"; key: PageKey; label: string; missing: string };

export async function dashboard(db: Q, now = new Date()) {
  const month = tallinnMonth(now);
  const { start: monthStart, end: monthEnd } = tallinnMonthRange(month);
  const today = dayBefore(now, 0);
  const first = dayBefore(now, 13);
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
  const stuckSince = new Date(now.getTime() - 30 * 60_000).toISOString();

  const [todaySales, monthSales, [people], [published], drafts, untranslated, [stuck], legal, latest, byDay, recent, leaving] = await Promise.all([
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
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(eq(orders.status, "pending"), sql`${orders.createdAt} < ${stuckSince}::timestamptz`)),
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
  ]);

  const attention: Attention[] = [];
  // first of all: the law sets the day
  if (leaving.count) attention.push({ kind: "withdrawals", ...leaving });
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
  if (stuck.n) attention.push({ kind: "stuck", count: stuck.n });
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

/** The numbers beside the admin's navigation: packs and articles in total, orders waiting over 30 minutes, withdrawals not dealt with. */
export async function navCounts(db: Q, now = new Date()) {
  const since = new Date(now.getTime() - 30 * 60_000).toISOString();
  const [[p], [a], [o], leaving] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(packs),
    db.select({ n: sql<number>`count(*)::int` }).from(posts),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(orders)
      .where(
        or(
          and(eq(orders.status, "pending"), sql`${orders.createdAt} < ${since}::timestamptz`),
          // paid, but the gift card did not cover its part (isShortOrder), and nothing has been given by hand yet
          and(eq(orders.status, "paid"), isNotNull(orders.giftCardId), eq(orders.giftCardCents, 0), sql`not exists (select 1 from ${entitlements} where ${entitlements.orderId} = ${orders.id})`),
        ),
      ),
    waitingWithdrawals(db),
  ]);
  return { packs: p.n, posts: a.n, stuckOrders: o.n, withdrawals: leaving.count };
}
