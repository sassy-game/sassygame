import { describe, expect, test } from "vitest";
import { changes, emptyRow, fromCard, keptOf, mergeCards, newUuid, stillKept, unsentRows, withKept, type Row } from "@/components/admin/card-rows";
import type { StoredCard } from "@/domain/admin/card-cells";

// The card table's rows as data: what is not saved yet must survive a page that comes again, a lost answer and a visit
// that ended without a connection.

const card = (id: string, et: string, position = 0): StoredCard => ({ id, type: "question", level: 1, position, body: { et }, optionA: {}, optionB: {} });
const typed = (r: Row, et: string): Row => ({ ...r, texts: { ...r.texts, body: { ...r.texts.body, et } }, status: "dirty" });
const texts = (rows: Row[]) => rows.map((r) => r.texts.body.et ?? "");
const [a, b, c] = ["a", "b", "c"].map((x) => card(x, x.toUpperCase()));
const none = new Set<string>();

test("a new id is a UUID the server takes", () => {
  expect(newUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(newUuid()).not.toBe(newUuid());
});

describe("the page comes again with the pack's cards", () => {
  test("pasted cards come in while another row is being written, and its text stays", () => {
    const rows = [typed(fromCard(a), "A uus"), fromCard(b), emptyRow("question", 1)];
    const merged = mergeCards(rows, [a, b], [a, b, c], none);
    expect(texts(merged)).toEqual(["A uus", "B", "C", ""]);
    expect(changes(merged[0])?.cells).toEqual([{ field: "body", locale: "et", value: "A uus" }]);
    // the empty last row is the same one: a focus in it stays
    expect(merged.at(-1)!.key).toBe(rows.at(-1)!.key);
  });

  test("changed and deleted elsewhere: taken over; deleted here: does not come back", () => {
    const rows = [fromCard(a), fromCard(b), emptyRow("question", 1)];
    expect(texts(mergeCards(rows, [a, b], [card("a", "A mujalt")], none))).toEqual(["A mujalt", ""]);
    expect(texts(mergeCards([rows[0], rows[2]], [a, b], [a, b], new Set(["b"])))).toEqual(["A", ""]);
  });

  test("a card made here after the page was read stays; one whose answer was lost is the same card, not a second one", () => {
    const made = fromCard(c);
    const lost = { ...typed(emptyRow("question", 1), "D"), status: "failed" as const };
    const merged = mergeCards([fromCard(a), made, lost, emptyRow("question", 1)], [a], [a, card(lost.newId, "D")], none);
    expect(texts(merged)).toEqual(["A", "D", "C", ""]);
    expect(merged[1]).toMatchObject({ id: lost.newId, key: lost.key });
  });
});

describe("kept on the device", () => {
  test("only what the server does not have is offered back", () => {
    const edited = keptOf(typed(fromCard(a), "A uus"));
    const [arrived, waiting] = [typed(emptyRow("question", 1), "Uus 1"), typed(emptyRow("question", 1), "Uus 2")].map(keptOf);
    const cards = [a, card(arrived.newId!, "Uus 1")];
    expect(stillKept([edited, arrived, waiting], cards)).toEqual([edited, waiting]);
    // made, but changed after that: offered as that card's edits
    expect(stillKept([arrived], [card(arrived.newId!, "Uus")])).toEqual([{ ...arrived, id: arrived.newId }]);
    // the card was deleted since
    expect(stillKept([edited], [b])).toEqual([]);
  });

  test("what was typed since the page opened is not written over", () => {
    const kept = { ...keptOf(fromCard(a)), level: 3, texts: { body: { et: "vana", en: "old" }, optionA: {}, optionB: {} } };
    const now = typed(fromCard(a), "uuem");
    const back = withKept(now, kept, (what) => what === "body|et");
    expect(back.texts.body).toMatchObject({ et: "uuem", en: "old" });
    expect(back.level).toBe(3);
  });

  test("a row with nothing in it is not something to keep", () => {
    expect(unsentRows([fromCard(a), emptyRow("question", 1), typed(fromCard(b), "B ")])).toEqual([]);
  });
});
