import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { cards, scenarios } from "@/db/schema";
import { grantPack, savePlay } from "@/domain/packs";
import { progressAt, startedPlays, unfinished } from "@/domain/play/progress";
import { makePack, makeTestDb, makeUser, tx } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const withCards = async (n: number, over: Parameters<typeof makePack>[1] = {}) => {
  const pack = await makePack(db, over);
  await db.insert(cards).values(Array.from({ length: n }, (_, i) => ({ packId: pack.id, type: "question" as const, position: i, body: tx(`Q${i}`) })));
  return pack;
};

describe("how far a player is", () => {
  test("the card on the table is not played yet; the end of the deck is all of it", () => {
    expect(progressAt(0, 12)).toEqual({ played: 0, total: 12, left: 12, done: false });
    expect(progressAt(5, 12)).toEqual({ played: 5, total: 12, left: 7, done: false });
    expect(progressAt(11, 12)).toEqual({ played: 11, total: 12, left: 1, done: false });
    expect(progressAt(12, 12)).toEqual({ played: 12, total: 12, left: 0, done: true });
  });

  test("a pack that got shorter, a broken position and an empty pack", () => {
    expect(progressAt(20, 12)).toEqual({ played: 12, total: 12, left: 0, done: true });
    expect(progressAt(-3, 12).played).toBe(0);
    expect(progressAt(0, 0).done).toBe(false);
  });

  test("all started packs, the latest first; finished ones are not to continue", async () => {
    const user = await makeUser(db);
    const [a, b, c] = [await withCards(10), await withCards(4), await withCards(3)];
    await savePlay(db, user.id, a.id, 3, new Date("2026-12-20"));
    await savePlay(db, user.id, b.id, 4, new Date("2026-12-21"));
    await savePlay(db, user.id, c.id, 1, new Date("2026-12-22"));
    const plays = await startedPlays(db, user);
    expect(plays.map((p) => p.pack.id)).toEqual([c.id, b.id, a.id]);
    expect(unfinished(plays).map((p) => [p.pack.id, p.progress.played, p.progress.left])).toEqual([[c.id, 1, 2], [a.id, 3, 7]]);
  });

  test("a Game Room with two of three scenarios played has one left", async () => {
    const user = await makeUser(db);
    const room = await makePack(db, { world: "room", kind: "scenarios" });
    await db.insert(scenarios).values([1, 2, 3].map((n) => ({ packId: room.id, slug: `s${n}`, position: n, title: tx(`S${n}`) })));
    await savePlay(db, user.id, room.id, 2);
    expect(unfinished(await startedPlays(db, user))[0].progress).toEqual({ played: 2, total: 3, left: 1, done: false });
  });

  test("a tried sample of a paid pack counts only once it is bought; an empty pack never", async () => {
    const user = await makeUser(db);
    const paid = await withCards(8, { priceCents: 590 });
    const empty = await makePack(db);
    await savePlay(db, user.id, paid.id, 2);
    await savePlay(db, user.id, empty.id, 0);
    expect(await startedPlays(db, user)).toEqual([]);
    await grantPack(db, user.id, paid.id, "purchase");
    expect((await startedPlays(db, user)).map((p) => p.pack.id)).toEqual([paid.id]);
  });
});
