import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { countOf, releaseSlot, sweepKv, takeSlot } from "@/server/kv";
import { makeTestDb } from "./helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe("rate-limit slots", () => {
  test("takes up to the limit, gives back, never below zero", async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => takeSlot(db, "rl:t:a", 3, 60)));
    expect(results.filter(Boolean)).toHaveLength(3);
    await releaseSlot(db, "rl:t:a");
    expect(await countOf(db, "rl:t:a")).toBe(2);
    expect(await takeSlot(db, "rl:t:a", 3, 60)).toBe(true);
    for (let i = 0; i < 5; i++) await releaseSlot(db, "rl:t:a");
    expect(await countOf(db, "rl:t:a")).toBe(0);
  });

  test("an expired window starts again and is swept", async () => {
    const past = new Date(Date.now() - 120_000);
    expect(await takeSlot(db, "rl:t:b", 1, 60, past)).toBe(true);
    expect(await takeSlot(db, "rl:t:b", 1, 60)).toBe(true);
    expect(await takeSlot(db, "rl:t:c", 1, 60, past)).toBe(true);
    expect(await sweepKv(db)).toBeGreaterThanOrEqual(1);
    expect(await countOf(db, "rl:t:c")).toBe(0);
  });
});
