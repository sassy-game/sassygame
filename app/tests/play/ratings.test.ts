import { beforeAll, describe, expect, test } from "vitest";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { ratings, scenarios, users } from "@/db/schema";
import { averageText, cleanComment, comment, COMMENT_MAX, packComments, packRating, packScores, publicScore, PUBLIC_SCORE_MIN, rate } from "@/domain/ratings";
import { playerCommentMessage } from "@/server/player-comment";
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

describe("a few words after the stars", () => {
  test("cleaned as kept: trimmed, no control characters, at most one empty line; nothing left is null", () => {
    expect(cleanComment("  Väga mõnus! 🔥  ")).toBe("Väga mõnus! 🔥");
    expect(cleanComment("üks\r\n\r\n\r\n\r\nkaks\u0007\tkolm")).toBe("üks\n\nkaks kolm");
    expect(cleanComment(" \n\t ")).toBeNull();
  });

  test("only a player with stars for the game can write; writing again replaces it, and new stars keep it", async () => {
    const pack = await makePack(db);
    const deck = { packId: pack.id, scenarioId: null };
    expect(await comment(db, deck, { device: PHONE_A }, "Tere")).toBeNull();
    await rate(db, deck, { device: PHONE_A }, 4);
    expect(await comment(db, deck, { device: PHONE_A }, "Esimene")).toBe(4);
    expect(await comment(db, deck, { device: PHONE_A }, "Teine")).toBe(4);
    await rate(db, deck, { device: PHONE_A }, 5);
    const { total, items } = await packComments(db, pack.id);
    expect(total).toBe(1);
    expect(items[0]).toMatchObject({ stars: 5, text: "Teine", scenario: null, withAccount: false });
    // another player's stars are not theirs to write on
    expect(await comment(db, deck, { device: PHONE_B }, "Võõras")).toBeNull();
  });

  test("null takes the words away; text that is not cleaned or too long is refused", async () => {
    const pack = await makePack(db);
    const deck = { packId: pack.id, scenarioId: null };
    await rate(db, deck, { device: PHONE_A }, 3);
    await comment(db, deck, { device: PHONE_A }, "Midagi");
    await comment(db, deck, { device: PHONE_A }, null);
    expect((await packComments(db, pack.id)).total).toBe(0);
    await expect(comment(db, deck, { device: PHONE_A }, " tühik ")).rejects.toThrow();
    await expect(comment(db, deck, { device: PHONE_A }, "x".repeat(COMMENT_MAX + 1))).rejects.toThrow();
  });

  test("per scenario, newest first, with the scenario and whether the player had an account", async () => {
    const pack = await makePack(db);
    const user = await makeUser(db);
    const one = await scenario(pack.id, "one");
    const two = await scenario(pack.id, "two");
    await rate(db, { packId: pack.id, scenarioId: one.id }, { userId: user.id }, 2);
    await comment(db, { packId: pack.id, scenarioId: one.id }, { userId: user.id }, "Liiga lühike");
    await new Promise((r) => setTimeout(r, 5)); // so the two are not written in the same moment
    await rate(db, { packId: pack.id, scenarioId: two.id }, { device: PHONE_B }, 5);
    await comment(db, { packId: pack.id, scenarioId: two.id }, { device: PHONE_B }, "Parim!");
    // a scenario's words are not the deck's: the same player has none for the other scenario
    expect(await comment(db, { packId: pack.id, scenarioId: two.id }, { userId: user.id }, "Ei")).toBeNull();
    const { total, items } = await packComments(db, pack.id);
    expect(total).toBe(2);
    expect(items.map((c) => [c.text, c.scenario?.et, c.withAccount])).toEqual([
      ["Parim!", "two", false],
      ["Liiga lühike", "one", true],
    ]);
    await db.delete(users).where(eq(users.id, user.id));
    expect((await packComments(db, pack.id)).items.map((c) => c.text)).toEqual(["Parim!"]);
  });
});

describe("what the pack page and the team's chat get", () => {
  test("the page shows signed-in players' average only once enough of them have rated", async () => {
    const pack = await makePack(db);
    const deck = { packId: pack.id, scenarioId: null };
    await rate(db, deck, { device: PHONE_A }, 1);
    const players = await Promise.all(Array.from({ length: PUBLIC_SCORE_MIN }, () => makeUser(db)));
    for (const [i, u] of players.slice(0, -1).entries()) await rate(db, deck, { userId: u.id }, i % 2 ? 4 : 5);
    expect(await publicScore(db, pack.id)).toBeNull();
    await rate(db, deck, { userId: players.at(-1)!.id }, 5);
    // the phone's one star never counts
    expect(await publicScore(db, pack.id)).toEqual({ average: 4.6, count: PUBLIC_SCORE_MIN });
  });

  test("a comment's message says the pack, the stars and the words, never who", () => {
    const text = playerCommentMessage({ pack: "Julge veidi", scenario: null, stars: 4, text: "Väga lahe!", withAccount: false });
    expect(text).toBe("⭐ Mängija kommentaar\nPakk: Julge veidi\nHinnang: ★★★★☆ (4/5)\n\nVäga lahe!\n\nKirjutas mängija ilma kontota.");
    expect(playerCommentMessage({ pack: "Mängutuba", scenario: "Esimene õhtu", stars: 5, text: "Jah", withAccount: true })).toContain("Stsenaarium: Esimene õhtu");
  });
});
