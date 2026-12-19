import { beforeAll, describe, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { ratings, scenarios, users } from "@/db/schema";
import { averageText, packRating, packScores, rate } from "@/domain/ratings";
import { makePack, makeUser, makeTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const PHONE_A = "0b9a2f5e-3c41-4c8e-9f2a-6d1b7e8c9a01";
const PHONE_B = "0b9a2f5e-3c41-4c8e-9f2a-6d1b7e8c9a02";

async function scenario(packId: string, slug: string) {
  const [row] = await db.insert(scenarios).values({ packId, slug, title: { et: slug } }).returning();
  return row;
}

describe("stars after a game", () => {
  test("one rating per player and deck: a new tap replaces the old one", async () => {
    const pack = await makePack(db);
    const deck = { packId: pack.id, scenarioId: null };
    await rate(db, deck, { device: PHONE_A }, 2);
    await rate(db, deck, { device: PHONE_A }, 5);
    await rate(db, deck, { device: PHONE_B }, 4);
    const rows = await db.select().from(ratings).where(eq(ratings.packId, pack.id));
    expect(rows.map((r) => r.stars).sort()).toEqual([4, 5]);
    expect((await packScores(db)).get(pack.id)).toEqual({ average: 4.5, count: 2 });
  });

  test("a signed-in player counts once, by the account, and goes with it", async () => {
    const pack = await makePack(db);
    const user = await makeUser(db);
    const deck = { packId: pack.id, scenarioId: null };
    await rate(db, deck, { userId: user.id }, 3);
    await rate(db, deck, { userId: user.id }, 1);
    expect((await packRating(db, pack.id)).count).toBe(1);
    await db.delete(users).where(eq(users.id, user.id));
    expect((await packRating(db, pack.id)).count).toBe(0);
  });

  test("a Game Room is rated per scenario; the pack's score takes all of them", async () => {
    const pack = await makePack(db, { kind: "scenarios" });
    const one = await scenario(pack.id, "one");
    const two = await scenario(pack.id, "two");
    await rate(db, { packId: pack.id, scenarioId: one.id }, { device: PHONE_A }, 5);
    await rate(db, { packId: pack.id, scenarioId: two.id }, { device: PHONE_A }, 3);
    await rate(db, { packId: pack.id, scenarioId: two.id }, { device: PHONE_A }, 2);
    await rate(db, { packId: pack.id, scenarioId: two.id }, { device: PHONE_B }, 4);

    const r = await packRating(db, pack.id);
    expect(r.count).toBe(3);
    expect(r.average).toBeCloseTo(11 / 3);
    expect(r.spread).toEqual([0, 1, 0, 1, 1]);
    expect(r.scenarios.get(one.id)).toEqual({ average: 5, count: 1 });
    expect(r.scenarios.get(two.id)).toEqual({ average: 3, count: 2 });
  });

  test("only 1 to 5 whole stars", async () => {
    const pack = await makePack(db);
    for (const bad of [0, 6, 2.5]) await expect(rate(db, { packId: pack.id, scenarioId: null }, { device: PHONE_A }, bad)).rejects.toThrow();
  });

  test("a pack nobody rated has no score", async () => {
    const pack = await makePack(db);
    expect((await packScores(db)).has(pack.id)).toBe(false);
    expect(await packRating(db, pack.id)).toMatchObject({ average: 0, count: 0, spread: [0, 0, 0, 0, 0] });
  });

  test("the average reads with a decimal comma in Estonian", () => {
    expect(averageText(4.567)).toBe("4,6");
    expect(averageText(4, "en")).toBe("4.0");
  });
});
