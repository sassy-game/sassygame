import { beforeAll, describe, expect, test } from "vitest";
import { savedPosition } from "@/app/[locale]/play/_lib/data";
import type { Db } from "@/db/client";
import { savePlay } from "@/domain/packs";
import { parseSavedGame, savedGameKey } from "@/domain/play/saved";
import { makePack, makeTestDb, makeUser } from "../helpers/db";

describe("a saved game on the phone", () => {
  test("round trip", () => {
    const game = { p: 3, tally: { matches: 1, rounds: 2 }, scores: [2, 1], seed: 12345 };
    expect(parseSavedGame(JSON.stringify(game))).toEqual(game);
  });

  test("malformed parts are dropped, the rest kept", () => {
    expect(parseSavedGame(JSON.stringify({ p: -1, tally: { matches: 5, rounds: 1 }, scores: [1], seed: 2 ** 40 }))).toEqual({});
    expect(parseSavedGame(JSON.stringify({ p: 2, seed: "x" }))).toEqual({ p: 2 });
  });

  test("nothing, broken JSON or the wrong shape read as a new game", () => {
    expect(parseSavedGame(null)).toEqual({});
    expect(parseSavedGame("{")).toEqual({});
    expect(parseSavedGame("[1,2]")).toEqual({});
    expect(parseSavedGame("7")).toEqual({});
  });

  test("one key per pack", () => {
    expect(savedGameKey("first-spark")).toBe("sg.play.first-spark");
  });
});

describe("the saved position of a signed-in player", () => {
  let db: Db;
  beforeAll(async () => {
    db = await makeTestDb();
  });

  test("null until played, then the latest position", async () => {
    const [pack, user, other] = [await makePack(db), await makeUser(db), await makeUser(db)];
    expect(await savedPosition(db, user.id, pack.id)).toBeNull();
    await savePlay(db, user.id, pack.id, 2);
    await savePlay(db, user.id, pack.id, 5);
    expect(await savedPosition(db, user.id, pack.id)).toBe(5);
    expect(await savedPosition(db, other.id, pack.id)).toBeNull();
  });
});
