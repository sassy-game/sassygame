import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import type { Q } from "@/db/client";
import { creators, orders } from "@/db/schema";
import { MONTH_RE, tallinnMonthRange, TZ } from "./form";

// The creators' sales report: per creator and month (Tallinn time, by the payment time), the paid orders attributed to
// them (orders.creatorId), the gross revenue (what the buyer paid, amountCents) and the commission due. Commissions are
// paid by hand, so the report also comes as CSV. Refunded, pending, failed and cancelled orders do not count. A gift card
// counts once, when it is bought (that is when the money comes): what it later pays for brings no revenue again.

export type ReportRow = {
  month: string;
  creatorId: string;
  creatorName: string;
  creatorSlug: string;
  orders: number;
  revenueCents: number;
  commissionPercent: number;
  commissionCents: number;
};
export type ReportTotals = { orders: number; revenueCents: number; commissionCents: number };
export type Report = { rows: ReportRow[]; totals: ReportTotals };

/** revenue × percent / 100, rounded to whole cents (half up). Integer arithmetic: no floating-point surprises. */
export function commissionCents(revenueCents: number, percent: number): number {
  return Math.floor((revenueCents * percent + 50) / 100);
}

/**
 * The report. `month` ("2026-11") limits it to one Tallinn month; `creatorId` to one creator. The commission is each
 * row's own rounding (that is what gets paid), and the total row adds the rows up. The percentage is the creator's
 * current one: the schema keeps no history of it.
 */
export async function creatorSalesReport(db: Q, opts: { month?: string | null; creatorId?: string | null } = {}): Promise<Report> {
  const paidTime = sql`coalesce(${orders.paidAt}, ${orders.createdAt})`;
  const monthOf = sql<string>`to_char(${paidTime} at time zone ${sql.raw(`'${TZ}'`)}, 'YYYY-MM')`;
  const where: SQL[] = [eq(orders.status, "paid")];
  if (opts.month && MONTH_RE.test(opts.month)) {
    const { start, end } = tallinnMonthRange(opts.month);
    where.push(sql`${paidTime} >= ${start.toISOString()}::timestamptz`, sql`${paidTime} < ${end.toISOString()}::timestamptz`);
  }
  if (opts.creatorId) where.push(eq(orders.creatorId, opts.creatorId));

  const grouped = await db
    .select({
      month: monthOf,
      creatorId: creators.id,
      creatorName: creators.name,
      creatorSlug: creators.slug,
      commissionPercent: creators.commissionPercent,
      orders: sql<number>`count(*)::int`,
      revenueCents: sql<number>`coalesce(sum(${orders.amountCents}), 0)::int`,
    })
    .from(orders)
    .innerJoin(creators, eq(orders.creatorId, creators.id))
    .where(and(...where))
    .groupBy(monthOf, creators.id, creators.name, creators.slug, creators.commissionPercent)
    .orderBy(sql`1 desc`, asc(creators.name));

  const rows: ReportRow[] = grouped.map((g) => ({ ...g, commissionCents: commissionCents(g.revenueCents, g.commissionPercent) }));
  const totals = rows.reduce<ReportTotals>(
    (t, r) => ({ orders: t.orders + r.orders, revenueCents: t.revenueCents + r.revenueCents, commissionCents: t.commissionCents + r.commissionCents }),
    { orders: 0, revenueCents: 0, commissionCents: 0 },
  );
  return { rows, totals };
}

/** Cents as "12,34" (Estonian Excel reads the decimal comma). */
const euros = (cents: number) => `${cents < 0 ? "-" : ""}${Math.floor(Math.abs(cents) / 100)},${String(Math.abs(cents) % 100).padStart(2, "0")}`;

/** A CSV field: quoted when it holds the separator, a quote or a line break; a leading =, +, - or @ is defused. */
function csvField(v: string | number): string {
  let s = String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** The report as CSV for Excel: ";"-separated, decimal comma, a BOM so the letters õäöü survive, a total row last. */
export function reportCsv(report: Report): string {
  const head = ["Kuu", "Looja", "Lingi lõpp", "Tellimusi", "Müük (EUR)", "Vahendustasu %", "Vahendustasu (EUR)"];
  const lines = [head, ...report.rows.map((r) => [r.month, r.creatorName, r.creatorSlug, r.orders, euros(r.revenueCents), r.commissionPercent, euros(r.commissionCents)])];
  lines.push(["Kokku", "", "", report.totals.orders, euros(report.totals.revenueCents), "", euros(report.totals.commissionCents)]);
  return "﻿" + lines.map((l) => l.map(csvField).join(";")).join("\r\n") + "\r\n";
}
