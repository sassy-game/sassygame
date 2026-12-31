import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { dashboard } from "@/domain/admin/dashboard";
import { commissionCents, creatorSalesReport, reportCsv } from "@/domain/admin/reports";
import { cards, pages } from "@/db/schema";
import { makePack, makeTestDb, tx } from "../helpers/db";
import { makeCreator, makeOrder } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe("commission", () => {
  test("revenue × percent, rounded half up to whole cents", () => {
    expect(commissionCents(690, 15)).toBe(104); // 103.5 → 104
    expect(commissionCents(1234, 15)).toBe(185); // 185.1 → 185
    expect(commissionCents(1230, 15)).toBe(185); // 184.5 → 185
    expect(commissionCents(999, 33)).toBe(330); // 329.67 → 330
    expect(commissionCents(0, 50)).toBe(0);
    expect(commissionCents(12345, 0)).toBe(0);
    expect(commissionCents(12345, 100)).toBe(12345);
  });
});

describe("creator sales report", () => {
  test("only paid orders count, grouped per creator and Tallinn month, with a total row of the rounded rows", async () => {
    const pack = await makePack(db, { priceCents: 690 });
    const anna = await makeCreator(db, { name: "Anna", commissionPercent: 15 });
    const ben = await makeCreator(db, { name: "Ben", commissionPercent: 20 });

    // November 2026 in Tallinn (UTC+2): two paid orders for Anna, one for Ben
    await makeOrder(db, { packId: pack.id, creatorId: anna.id, amountCents: 690, paidAt: new Date("2026-11-03T10:00:00Z") });
    await makeOrder(db, { packId: pack.id, creatorId: anna.id, amountCents: 621, paidAt: new Date("2026-11-30T21:59:00Z") }); // 23:59 Tallinn
    await makeOrder(db, { packId: pack.id, creatorId: ben.id, amountCents: 490, paidAt: new Date("2026-11-10T10:00:00Z") });
    // 1 December 00:30 in Tallinn, though still November in UTC
    await makeOrder(db, { packId: pack.id, creatorId: anna.id, amountCents: 1000, paidAt: new Date("2026-11-30T22:30:00Z") });
    // not paid: never counted
    for (const status of ["pending", "failed", "cancelled", "refunded"] as const) {
      await makeOrder(db, { packId: pack.id, creatorId: anna.id, amountCents: 5000, status, paidAt: new Date("2026-11-05T10:00:00Z") });
    }
    // no creator: not in the report
    await makeOrder(db, { packId: pack.id, amountCents: 700, paidAt: new Date("2026-11-05T10:00:00Z") });

    const nov = await creatorSalesReport(db, { month: "2026-11" });
    const own = nov.rows.filter((r) => r.creatorId === anna.id || r.creatorId === ben.id);
    expect(own).toEqual([
      expect.objectContaining({ month: "2026-11", creatorName: "Anna", orders: 2, revenueCents: 1311, commissionPercent: 15, commissionCents: 197 }), // 196.65
      expect.objectContaining({ month: "2026-11", creatorName: "Ben", orders: 1, revenueCents: 490, commissionPercent: 20, commissionCents: 98 }),
    ]);
    expect(nov.totals).toEqual({ orders: 3, revenueCents: 1801, commissionCents: 295 });

    const dec = await creatorSalesReport(db, { month: "2026-12", creatorId: anna.id });
    expect(dec.rows).toEqual([expect.objectContaining({ month: "2026-12", orders: 1, revenueCents: 1000, commissionCents: 150 })]);

    const all = await creatorSalesReport(db, { creatorId: anna.id });
    expect(all.rows.map((r) => [r.month, r.orders])).toEqual([
      ["2026-12", 1],
      ["2026-11", 2],
    ]);
    expect(all.totals).toEqual({ orders: 3, revenueCents: 2311, commissionCents: 347 });
  });

  test("the total adds the rows' own rounding, so it is exactly what gets paid", async () => {
    const pack = await makePack(db);
    const c = await makeCreator(db, { name: "Cleo", commissionPercent: 15 });
    // one order per month, each 103.5 cents of commission → 104 each; rounding the sum (207) would pay one cent less
    await makeOrder(db, { packId: pack.id, creatorId: c.id, amountCents: 690, paidAt: new Date("2025-01-10T10:00:00Z") });
    await makeOrder(db, { packId: pack.id, creatorId: c.id, amountCents: 690, paidAt: new Date("2025-02-10T10:00:00Z") });
    const r = await creatorSalesReport(db, { creatorId: c.id });
    expect(r.rows.map((x) => x.commissionCents)).toEqual([104, 104]);
    expect(r.totals.commissionCents).toBe(208);
  });

  test("CSV: semicolons, decimal comma, quoted names, a total row and a BOM", () => {
    const csv = reportCsv({
      rows: [
        { month: "2026-11", creatorId: "x", creatorName: 'Anna "A"; podcast', creatorSlug: "anna", orders: 2, revenueCents: 1311, commissionPercent: 15, commissionCents: 197 },
        { month: "2026-11", creatorId: "y", creatorName: "=cmd", creatorSlug: "y", orders: 1, revenueCents: 5, commissionPercent: 20, commissionCents: 1 },
      ],
      totals: { orders: 3, revenueCents: 1316, commissionCents: 198 },
    });
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines[0]).toBe("Kuu;Looja;Lingi lõpp;Tellimusi;Müük (EUR);Vahendustasu %;Vahendustasu (EUR)");
    expect(lines[1]).toBe('2026-11;"Anna ""A""; podcast";anna;2;13,11;15;1,97');
    expect(lines[2]).toBe("2026-11;'=cmd;y;1;0,05;20;0,01");
    expect(lines[3]).toBe("Kokku;;;3;13,16;;1,98");
  });
});

describe("dashboard", () => {
  test("counts this Tallinn month's paid orders and revenue", async () => {
    const fresh = await makeTestDb();
    const pack = await makePack(fresh, { status: "published" });
    await makePack(fresh, { status: "draft" });
    await makeOrder(fresh, { packId: pack.id, amountCents: 690, paidAt: new Date("2026-11-15T10:00:00Z") });
    await makeOrder(fresh, { packId: pack.id, amountCents: 490, paidAt: new Date("2026-10-31T22:30:00Z") }); // 1 Nov 00:30 Tallinn
    await makeOrder(fresh, { packId: pack.id, amountCents: 999, paidAt: new Date("2026-10-31T21:30:00Z") }); // 31 Oct
    await makeOrder(fresh, { packId: pack.id, amountCents: 999, status: "refunded", paidAt: new Date("2026-11-15T10:00:00Z") });
    const d = await dashboard(fresh, new Date("2026-11-29T12:00:00Z"));
    expect(d).toMatchObject({ month: "2026-11", packs: { published: 1, drafts: 1 }, monthSales: { orders: 2, cents: 1180 }, today: { orders: 0, cents: 0 } });
    expect(d.latest).toHaveLength(4);
  });

  test("today, 14 days by Tallinn day, and what needs attention", async () => {
    const fresh = await makeTestDb();
    const now = new Date("2026-11-29T12:00:00Z");
    const pack = await makePack(fresh, { status: "published", position: 0 });
    const draft = await makePack(fresh, { status: "draft", title: tx("Pooleli") });
    await makeOrder(fresh, { packId: pack.id, amountCents: 500, paidAt: new Date("2026-11-28T22:30:00Z") }); // 29 Nov 00:30 Tallinn
    await makeOrder(fresh, { packId: pack.id, amountCents: 300, paidAt: new Date("2026-11-16T10:00:00Z") }); // 14 days back: the first bar
    await makeOrder(fresh, { packId: pack.id, amountCents: 900, paidAt: new Date("2026-11-15T10:00:00Z") }); // outside the 14 days
    await makeOrder(fresh, { packId: pack.id, status: "pending", createdAt: new Date("2026-11-29T10:59:00Z") }); // waiting over an hour
    await fresh.insert(cards).values([
      { packId: pack.id, type: "question", position: 0, body: tx("Kõik keeled") },
      { packId: pack.id, type: "question", position: 1, body: { et: "Ainult eesti", en: "Only English", ru: " " } },
      { packId: pack.id, type: "choice", position: 2, body: {}, optionA: tx("A"), optionB: { et: "B", en: "B", ru: "" } },
    ]);
    await fresh.insert(pages).values({ key: "terms", title: tx("T"), body: { et: "Tekst", en: "", ru: "Текст" } });

    const d = await dashboard(fresh, now);
    expect(d.today).toEqual({ cents: 500, orders: 1 });
    expect(d.days).toHaveLength(14);
    expect([d.days[0].day, d.days[0].cents, d.days[13].day, d.days[13].cents]).toEqual(["2026-11-16", 300, "2026-11-29", 500]);

    const kinds = d.attention.map((a) => a.kind);
    // a buyer's money first, then the work that can wait
    expect(kinds).toEqual(["stuck", "translations", "draft", "page", "page", "page"]);
    const tr = d.attention[1];
    const [second] = await fresh.select().from(cards).where(eq(cards.position, 1));
    expect(tr).toMatchObject({ kind: "translations", packId: pack.id, cardId: second.id, count: 2 });
    expect(d.attention[2]).toMatchObject({ kind: "draft", packId: draft.id });
    expect(d.attention[3]).toMatchObject({ kind: "page", key: "terms", missing: "EN" });
    expect(d.recent.map((r) => r.kind)).toContain("page");
  });
});
