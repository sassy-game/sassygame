import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { parseBulkCards, parseBulkTranslations } from "@/domain/admin/card-bulk";
import { addCard, bulkCards, bulkSchema, deleteCard, listCards, moveCard, parseCard } from "@/domain/admin/cards";
import { makePack, makeTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe("bulk paste parsing", () => {
  test("one card per line, empty lines skipped, [n] sets the level", () => {
    const r = parseBulkCards("Mis sind naerma ajab?\n\n  [3] Mida sa ihaldad?  \r\n[9] Nine is no level", { type: "question", level: 2 });
    expect(r.errors).toEqual([]);
    expect(r.cards).toEqual([
      { line: 1, level: 2, body: "Mis sind naerma ajab?", optionA: "", optionB: "" },
      { line: 3, level: 3, body: "Mida sa ihaldad?", optionA: "", optionB: "" },
      { line: 4, level: 2, body: "[9] Nine is no level", optionA: "", optionB: "" },
    ]);
  });

  test("choice: 'A | B' or 'lead-in | A | B'; anything else is an error with its line", () => {
    const r = parseBulkCards("Kael | Selg\nSuudlus | Aeglane | Ootamatu\nOnly one\nA | | B", { type: "choice", level: 1 });
    expect(r.cards).toEqual([
      { line: 1, level: 1, body: "", optionA: "Kael", optionB: "Selg" },
      { line: 2, level: 1, body: "Suudlus", optionA: "Aeglane", optionB: "Ootamatu" },
    ]);
    expect(r.errors.map((e) => e.line)).toEqual([3, 4]);
  });

  test("guess: a question, or 'question | A | B'", () => {
    const r = parseBulkCards("Mäed või meri? | Mäed | Meri\nMis on mu lemmikvärv?\nPool | vastust", { type: "guess", level: 1 });
    expect(r.cards.map((c) => [c.body, c.optionA, c.optionB])).toEqual([
      ["Mäed või meri?", "Mäed", "Meri"],
      ["Mis on mu lemmikvärv?", "", ""],
    ]);
    expect(r.errors).toEqual([{ line: 3, message: expect.any(String) }]);
  });

  test("task cards keep a | as typed; overlong lines are refused", () => {
    expect(parseBulkCards("Tee nii | või naa", { type: "task", level: 1 }).cards[0].body).toBe("Tee nii | või naa");
    expect(parseBulkCards("x".repeat(1001), { type: "task", level: 1 }).errors).toHaveLength(1);
    expect(parseBulkCards("[2]", { type: "task", level: 1 }).errors).toHaveLength(1);
  });

  test("translations fill the existing cards in order; more lines than cards is an error", () => {
    const existing = [
      { id: "a", type: "choice" as const },
      { id: "b", type: "question" as const },
    ];
    expect(parseBulkTranslations("Neck | Back\n\n[2] What do you want?", existing)).toEqual({
      updates: [
        { id: "a", optionA: "Neck", optionB: "Back" },
        { id: "b", body: "What do you want?" },
      ],
      errors: [],
    });
    expect(parseBulkTranslations("one\ntwo\nthree", existing).errors).toHaveLength(1);
  });
});

describe("cards in a pack", () => {
  test("the type must be one the pack kind holds; choice needs both options", () => {
    expect(parseCard("questions", { type: "choice", level: "1", body: {}, optionA: { et: "A" }, optionB: { et: "B" } }).ok).toBe(false);
    expect(parseCard("this_or_that", { type: "task", level: "1", body: { et: "Üllatus" } })).toMatchObject({ ok: true, value: { optionA: {}, optionB: {} } });
    expect(parseCard("this_or_that", { type: "choice", level: "1", body: {}, optionA: { et: "A" }, optionB: {} })).toMatchObject({
      ok: false,
      errors: { "optionB.et": expect.any(String) },
    });
    expect(parseCard("questions", { type: "question", level: "1", body: { en: "Only English" } })).toMatchObject({ ok: false, errors: { "body.et": expect.any(String) } });
    expect(parseCard("guess", { type: "guess", level: "2", body: { et: "K?" }, optionA: { et: "A" } })).toMatchObject({ ok: false });
  });

  test("bulk add appends in order in the chosen language; nothing is saved when a line is wrong", async () => {
    const pack = await makePack(db, { kind: "this_or_that", world: "games" });
    const first = parseCard("this_or_that", { type: "task", level: "1", body: { et: "Olemasolev" } });
    if (!first.ok) throw new Error();
    await addCard(db, pack.id, first.value);

    const bad = await bulkCards(db, pack, bulkSchema.parse({ mode: "add", lang: "et", type: "choice", level: "2", text: "A | B\nbroken" }));
    expect(bad).toMatchObject({ ok: false, errors: { text: expect.stringContaining("Rida 2") } });
    expect(await listCards(db, pack.id)).toHaveLength(1);

    const ok = await bulkCards(db, pack, bulkSchema.parse({ mode: "add", lang: "en", type: "choice", level: "2", text: "Neck | Back\n[4] Kiss | Slow | Sudden" }));
    expect(ok).toMatchObject({ ok: true, value: { count: 2 } });
    const list = await listCards(db, pack.id);
    expect(list.map((c) => [c.position, c.type, c.level, c.body, c.optionA, c.optionB])).toEqual([
      [0, "task", 1, { et: "Olemasolev" }, {}, {}],
      [1, "choice", 2, {}, { en: "Neck" }, { en: "Back" }],
      [2, "choice", 4, { en: "Kiss" }, { en: "Slow" }, { en: "Sudden" }],
    ]);

    // a type the pack does not hold falls back to its first type
    await bulkCards(db, pack, bulkSchema.parse({ mode: "add", lang: "et", type: "challenge", level: "1", text: "C | D" }));
    expect((await listCards(db, pack.id)).at(-1)?.type).toBe("choice");
  });

  test("bulk translate fills one language and keeps the others", async () => {
    const pack = await makePack(db, { kind: "questions" });
    for (const et of ["Üks?", "Kaks?"]) {
      const v = parseCard("questions", { type: "question", level: "1", body: { et } });
      if (v.ok) await addCard(db, pack.id, v.value);
    }
    const r = await bulkCards(db, pack, bulkSchema.parse({ mode: "translate", lang: "ru", text: "Один?" }));
    expect(r).toMatchObject({ ok: true, value: { count: 1, total: 2 } });
    expect((await listCards(db, pack.id)).map((c) => c.body)).toEqual([{ et: "Üks?", ru: "Один?" }, { et: "Kaks?" }]);
  });

  test("move and delete keep positions 0, 1, 2…", async () => {
    const pack = await makePack(db, { kind: "questions" });
    const ids: string[] = [];
    for (const et of ["A", "B", "C"]) {
      const v = parseCard("questions", { type: "question", level: "1", body: { et } });
      if (v.ok) ids.push(await addCard(db, pack.id, v.value));
    }
    await moveCard(db, pack.id, ids[2], "up");
    expect((await listCards(db, pack.id)).map((c) => c.body.et)).toEqual(["A", "C", "B"]);
    await deleteCard(db, pack.id, ids[0]);
    expect((await listCards(db, pack.id)).map((c) => [c.position, c.body.et])).toEqual([
      [0, "C"],
      [1, "B"],
    ]);
  });
});
