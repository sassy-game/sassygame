import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { cards } from "@/db/schema";
import { accessTo, cardsOf, ownedPackIds, grantPack } from "@/domain/packs";
import { deckMode, hasOptions, toPlayCard } from "@/domain/play/cards";
import { isPlayable, previewSlice, resumeIndex } from "@/domain/play/preview";
import { lines, textSize } from "@/domain/play/text";
import { makePack, makeTestDb, makeUser, tx } from "../helpers/db";

describe("preview slicing", () => {
  const items = ["a", "b", "c", "d", "e"];

  test("full access: everything, nothing locked", () => {
    expect(previewSlice(items, { full: true })).toEqual({ playable: items, lockedCount: 0 });
  });

  test("a preview: the first cards, the rest counted but not sent", () => {
    const { playable, lockedCount } = previewSlice(items, { full: false, preview: 2 });
    expect(playable).toEqual(["a", "b"]);
    expect(lockedCount).toBe(3);
  });

  test("a preview of none or more than the pack", () => {
    expect(previewSlice(items, { full: false, preview: 0 })).toEqual({ playable: [], lockedCount: 5 });
    expect(previewSlice(items, { full: false, preview: 9 })).toEqual({ playable: items, lockedCount: 0 });
  });

  test("the slice is a copy", () => {
    const { playable } = previewSlice(items, { full: true });
    playable.push("x");
    expect(items).toHaveLength(5);
  });

  test("which index may be played", () => {
    expect(isPlayable(0, { full: false, preview: 1 })).toBe(true);
    expect(isPlayable(1, { full: false, preview: 1 })).toBe(false);
    expect(isPlayable(7, { full: true })).toBe(true);
    expect(isPlayable(-1, { full: true })).toBe(false);
  });

  test("resume only inside the deck and not at its start", () => {
    expect(resumeIndex(3, 8)).toBe(3);
    expect(resumeIndex(0, 8)).toBeNull();
    expect(resumeIndex(8, 8)).toBeNull();
    expect(resumeIndex(12, 2)).toBeNull();
    expect(resumeIndex(null, 8)).toBeNull();
    expect(resumeIndex(1.5, 8)).toBeNull();
  });
});

describe("what reaches the browser", () => {
  let db: Db;
  beforeAll(async () => {
    db = await makeTestDb();
  });

  test("a paid pack not owned: only the preview cards, in one language", async () => {
    const pack = await makePack(db, { kind: "challenge", world: "games", priceCents: 590, previewCount: 2 });
    await db.insert(cards).values(
      [1, 2, 3, 4].map((n) => ({ packId: pack.id, type: "challenge" as const, position: n, body: { et: `Kaart ${n}`, en: `Card ${n}`, ru: `Карта ${n}` } })),
    );
    const user = await makeUser(db);
    const all = await cardsOf(db, pack.id);

    const visitor = previewSlice(all, accessTo(pack, await ownedPackIds(db, user.id)));
    expect(visitor.playable.map((c) => toPlayCard(c, "en").body)).toEqual(["Card 1", "Card 2"]);
    expect(visitor.lockedCount).toBe(2);

    await grantPack(db, user.id, pack.id, "purchase");
    const owner = previewSlice(all, accessTo(pack, await ownedPackIds(db, user.id)));
    expect(owner.playable).toHaveLength(4);
    expect(owner.lockedCount).toBe(0);

    const admin = previewSlice(all, accessTo(pack, new Set(), { admin: true }));
    expect(admin.lockedCount).toBe(0);
  });

  test("a play card carries only the picked texts", () => {
    const card = toPlayCard({ id: "x", type: "choice", level: 9, body: tx("Hommik", "Morning"), optionA: tx("A"), optionB: {} }, "en");
    expect(card).toEqual({ id: "x", type: "choice", level: 5, body: "Morning", a: "A", b: "" });
    expect(hasOptions(card)).toBe(false);
  });

  test("in CHALLENGES every card plays as a question, a choice or a red deed card", () => {
    expect(deckMode({ type: "question", a: "", b: "" })).toBe("question");
    expect(deckMode({ type: "choice", a: "Magamistoas", b: "Kuskil avalikus kohas" })).toBe("choice");
    expect(deckMode({ type: "choice", a: "Ainult üks", b: "" })).toBe("question");
    expect(deckMode({ type: "task", a: "", b: "" })).toBe("deed");
    expect(deckMode({ type: "task", a: "Suudlen ise", b: "Lasen end suudelda" })).toBe("deedChoice");
    expect(deckMode({ type: "challenge", a: "", b: "" })).toBe("deed");
    expect(deckMode({ type: "guess", a: "", b: "" })).toBe("question");
    expect(deckMode({ type: "guess", a: "Tee", b: "Kohv" })).toBe("choice");
  });
});

describe("texts", () => {
  test("rules one per line", () => {
    expect(lines("One\r\n\n  Two  \nThree\n")).toEqual(["One", "Two", "Three"]);
    expect(lines("")).toEqual([]);
  });

  test("text size by length", () => {
    expect(textSize("Short")).toBe("l");
    expect(textSize("x".repeat(100))).toBe("m");
    expect(textSize("x".repeat(200))).toBe("s");
  });
});
