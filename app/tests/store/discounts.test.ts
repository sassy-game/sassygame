import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { orders } from "@/db/schema";
import { applyDiscount, checkCode, discountCents, normalizeCode } from "@/domain/discounts";
import { makePack, makeTestDb, makeUser } from "../helpers/db";
import { makeCode } from "./fixtures";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe("discount math (integer cents)", () => {
  test("percent off rounds to whole cents", () => {
    expect(discountCents(690, { percentOff: 10, amountOffCents: null })).toBe(69);
    expect(discountCents(695, { percentOff: 15, amountOffCents: null })).toBe(104); // 104.25
    expect(discountCents(695, { percentOff: 50, amountOffCents: null })).toBe(348); // 347.5 rounds half up
  });

  test("a fixed amount off", () => {
    expect(applyDiscount(690, { percentOff: null, amountOffCents: 200 })).toEqual({ priceCents: 690, discountCents: 200, totalCents: 490 });
  });

  test("the total never goes below 0", () => {
    expect(applyDiscount(490, { percentOff: null, amountOffCents: 1000 })).toEqual({ priceCents: 490, discountCents: 490, totalCents: 0 });
    expect(applyDiscount(490, { percentOff: 100, amountOffCents: null })).toEqual({ priceCents: 490, discountCents: 490, totalCents: 0 });
    expect(applyDiscount(0, { percentOff: 10, amountOffCents: null }).totalCents).toBe(0);
  });

  test("no code: the price", () => {
    expect(applyDiscount(690, null)).toEqual({ priceCents: 690, discountCents: 0, totalCents: 690 });
  });

  test("codes are matched without case or spaces", () => {
    expect(normalizeCode(" demo 10 ")).toBe("DEMO10");
    expect(normalizeCode(undefined)).toBe("");
  });
});

describe("code validation", () => {
  const now = new Date("2026-11-29T12:00:00Z");

  test("a live code works, typed in any case", async () => {
    const code = await makeCode(db, { code: "HELLO10" });
    const check = await checkCode(db, " hello10 ", now);
    expect(check).toEqual({ ok: true, code: expect.objectContaining({ id: code.id }) });
  });

  test("unknown, malformed and inactive codes do not work", async () => {
    await makeCode(db, { code: "SLEEPY", active: false });
    expect(await checkCode(db, "NOPE-NOT-HERE", now)).toEqual({ ok: false, problem: "unknown" });
    expect(await checkCode(db, "'; drop table--", now)).toEqual({ ok: false, problem: "unknown" });
    expect(await checkCode(db, "sleepy", now)).toEqual({ ok: false, problem: "inactive" });
  });

  test("only inside the start and end dates (the end itself is past)", async () => {
    await makeCode(db, { code: "LATER", startsAt: new Date("2026-12-01T00:00:00Z") });
    await makeCode(db, { code: "OVER", endsAt: now });
    await makeCode(db, { code: "WINDOW", startsAt: new Date("2026-11-01T00:00:00Z"), endsAt: new Date("2026-12-01T00:00:00Z") });
    expect(await checkCode(db, "LATER", now)).toEqual({ ok: false, problem: "notStarted" });
    expect(await checkCode(db, "OVER", now)).toEqual({ ok: false, problem: "expired" });
    expect((await checkCode(db, "WINDOW", now)).ok).toBe(true);
  });

  test("maxUses counts paid orders only", async () => {
    const code = await makeCode(db, { code: "TWICE", maxUses: 2 });
    const pack = await makePack(db, { priceCents: 500 });
    const user = await makeUser(db);
    const order = (status: "paid" | "pending" | "cancelled", i: number) => ({
      reference: `SG-9${i}${Math.floor(Math.random() * 1e6)}`,
      userId: user.id,
      email: user.email,
      packId: pack.id,
      priceCents: 500,
      discountCents: 50,
      amountCents: 450,
      discountCodeId: code.id,
      discountCode: code.code,
      status,
      provider: "mock",
    });
    await db.insert(orders).values([order("pending", 1), order("cancelled", 2), order("paid", 3)]);
    expect((await checkCode(db, "TWICE", now)).ok).toBe(true);
    await db.insert(orders).values(order("paid", 4));
    expect(await checkCode(db, "TWICE", now)).toEqual({ ok: false, problem: "usedUp" });
  });
});
