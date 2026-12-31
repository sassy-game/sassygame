import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { createCardFromRow, duplicateCard, moveCardTo, patchCard, restoreCard, tableCards, withCells } from "@/domain/admin/card-cells";
import { addCard, deleteCard } from "@/domain/admin/cards";
import { makePack, makeTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const q = (et: string, level = 1) => ({ type: "question" as const, level, body: { et }, optionA: {}, optionB: {} });

describe("withCells", () => {
  test("writes each cell in, an empty value takes the language away", () => {
    const t = withCells({ body: { et: "Tere", en: "Hi" }, optionA: {}, optionB: {} }, [
      { field: "body", locale: "en", value: "" },
      { field: "optionA", locale: "et", value: "A" },
    ]);
    expect(t).toEqual({ body: { et: "Tere", en: "" }, optionA: { et: "A" }, optionB: {} });
  });
});

describe("patchCard", () => {
  test("one cell, then the level: stored and answered", async () => {
    const pack = await makePack(db);
    const id = await addCard(db, pack.id, q("Esimene"));
    const r = await patchCard(db, pack.id, id, { cells: [{ field: "body", locale: "en", value: "  First  " }] });
    expect(r.ok && r.value.body).toEqual({ et: "Esimene", en: "First" });
    const r2 = await patchCard(db, pack.id, id, { level: 4 });
    expect(r2.ok && r2.value.level).toBe(4);
  });

  test("clearing the Estonian text is refused and the card keeps its text", async () => {
    const pack = await makePack(db);
    const id = await addCard(db, pack.id, q("Jääb alles"));
    const r = await patchCard(db, pack.id, id, { cells: [{ field: "body", locale: "et", value: " " }] });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors["body.et"]).toBeTruthy();
    expect((await tableCards(db, pack.id))[0].body.et).toBe("Jääb alles");
  });

  test("a type the pack does not hold is refused; a card of another pack is not found", async () => {
    const pack = await makePack(db);
    const other = await makePack(db);
    const id = await addCard(db, pack.id, q("Küsimus"));
    expect((await patchCard(db, pack.id, id, { type: "choice" })).ok).toBe(false);
    const r = await patchCard(db, other.id, id, { level: 2 });
    expect(!r.ok && r.errors._).toMatch(/ei leitud/);
  });

  test("a deed card's two options go together: A and B in one patch are fine", async () => {
    const pack = await makePack(db, { kind: "challenge", world: "games" });
    const id = await addCard(db, pack.id, { type: "task", level: 1, body: { et: "Mäed või meri?" }, optionA: {}, optionB: {} });
    expect((await patchCard(db, pack.id, id, { cells: [{ field: "optionA", locale: "et", value: "Mäed" }] })).ok).toBe(false);
    const both = await patchCard(db, pack.id, id, {
      cells: [
        { field: "optionA", locale: "et", value: "Mäed" },
        { field: "optionB", locale: "et", value: "Meri" },
      ],
    });
    expect(both.ok && [both.value.optionA.et, both.value.optionB.et]).toEqual(["Mäed", "Meri"]);
  });
});

describe("createCardFromRow", () => {
  test("a whole card is made last; a choice needs both A and B", async () => {
    const pack = await makePack(db, { kind: "challenge", world: "games" });
    const half = await createCardFromRow(db, pack.id, { type: "choice", level: 2, cells: [{ field: "optionA", locale: "et", value: "Kohv" }] });
    expect(half.ok).toBe(false);
    const whole = await createCardFromRow(db, pack.id, {
      type: "choice",
      level: 2,
      cells: [
        { field: "optionA", locale: "et", value: "Kohv" },
        { field: "optionB", locale: "et", value: "Tee" },
      ],
    });
    expect(whole.ok && [whole.value.position, whole.value.level, whole.value.optionB.et]).toEqual([0, 2, "Tee"]);
    const task = await createCardFromRow(db, pack.id, { type: "task", level: 1, cells: [{ field: "body", locale: "et", value: "Üllatus" }] });
    expect(task.ok && task.value.position).toBe(1);
  });

  test("sent again after a lost answer: one card, with what the row says now", async () => {
    const [pack, other] = [await makePack(db), await makePack(db)];
    const row = (value: string) => ({ id: crypto.randomUUID(), type: "question" as const, level: 1, cells: [{ field: "body" as const, locale: "et" as const, value }] });
    const first = row("Üks");
    expect(await createCardFromRow(db, pack.id, first)).toMatchObject({ ok: true, value: { id: first.id } });
    expect(await createCardFromRow(db, pack.id, { ...first, level: 3, cells: row("Üks, uuem").cells })).toMatchObject({ ok: true, value: { id: first.id, level: 3 } });
    expect((await tableCards(db, pack.id)).map((c) => c.body.et)).toEqual(["Üks, uuem"]);
    // the id of another pack's card changes nothing there
    expect((await createCardFromRow(db, other.id, first)).ok).toBe(false);
    expect((await tableCards(db, pack.id)).map((c) => c.body.et)).toEqual(["Üks, uuem"]);
  });

  test("right after a given card, the rest move down", async () => {
    const pack = await makePack(db);
    const a = await addCard(db, pack.id, q("A"));
    await addCard(db, pack.id, q("C"));
    const b = await createCardFromRow(db, pack.id, { type: "question", level: 1, cells: [{ field: "body", locale: "et", value: "B" }] }, a);
    expect(b.ok).toBe(true);
    expect((await tableCards(db, pack.id)).map((c) => [c.body.et, c.position])).toEqual([
      ["A", 0],
      ["B", 1],
      ["C", 2],
    ]);
  });
});

describe("order, copy, undo", () => {
  test("moveCardTo, duplicateCard, delete and restore keep a clean 0…n order", async () => {
    const pack = await makePack(db);
    const ids: string[] = [];
    for (const t of ["1", "2", "3", "4"]) ids.push(await addCard(db, pack.id, q(t)));
    await moveCardTo(db, pack.id, ids[3], 0);
    expect((await tableCards(db, pack.id)).map((c) => c.body.et)).toEqual(["4", "1", "2", "3"]);
    await moveCardTo(db, pack.id, ids[3], 99);
    expect((await tableCards(db, pack.id)).map((c) => c.body.et)).toEqual(["1", "2", "3", "4"]);

    const copy = await duplicateCard(db, pack.id, ids[1]);
    expect(copy.ok).toBe(true);
    expect((await tableCards(db, pack.id)).map((c) => c.body.et)).toEqual(["1", "2", "2", "3", "4"]);

    const before = (await tableCards(db, pack.id)).find((c) => c.id === ids[2])!;
    await deleteCard(db, pack.id, ids[2]);
    expect((await tableCards(db, pack.id)).map((c) => c.body.et)).toEqual(["1", "2", "2", "4"]);
    const back = await restoreCard(db, pack.id, before);
    expect(back.ok).toBe(true);
    const after = await tableCards(db, pack.id);
    expect(after.map((c) => c.body.et)).toEqual(["1", "2", "2", "3", "4"]);
    expect(after.map((c) => c.position)).toEqual([0, 1, 2, 3, 4]);
    // asked again after a lost answer: it is there, once
    expect((await restoreCard(db, pack.id, before)).ok).toBe(true);
    expect(await tableCards(db, pack.id)).toHaveLength(5);
  });
});
