import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { cards, packs } from "@/db/schema";
import { packChecks } from "@/domain/admin/publish";
import { getPackBySlug } from "@/domain/packs";
import { fingerprint, markPackTried, packFingerprint, tryState } from "@/domain/play/tried";
import { makePack, makeTestDb, tx } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

async function draftWithCards(texts: string[]) {
  const pack = await makePack(db, { status: "draft", tagline: tx("Kaks inimest") });
  if (texts.length) await db.insert(cards).values(texts.map((t, i) => ({ packId: pack.id, type: "question" as const, position: i, body: tx(t) })));
  return pack;
}
const reload = async (id: string) => (await db.select().from(packs).where(eq(packs.id, id)))[0];

describe("fingerprint", () => {
  test("the same content in another key order gives the same fingerprint; times and order fields do not count", () => {
    const base = { kind: "questions" as const, title: tx("A"), tagline: tx("B") };
    const card = { id: "c1", packId: "p", type: "question", position: 0, level: 1, body: { et: "x", en: "y", ru: "z" }, optionA: {}, optionB: {}, createdAt: new Date(1), updatedAt: new Date(1) };
    const same = { ...card, body: { ru: "z", en: "y", et: "x" }, position: 7, createdAt: new Date(2), updatedAt: new Date(3) };
    // @ts-expect-error a plain object stands in for a card row
    expect(fingerprint(base, [card])).toBe(fingerprint(base, [same]));
    // @ts-expect-error as above
    expect(fingerprint(base, [card])).not.toBe(fingerprint(base, [{ ...card, body: { ...card.body, en: "y!" } }]));
    // @ts-expect-error as above
    expect(fingerprint(base, [card])).not.toBe(fingerprint({ ...base, title: tx("A2") }, [card]));
  });
});

describe("trying a pack through", () => {
  test("a pack is untried until an admin reaches its end, and tried while it holds what was played", async () => {
    const pack = await draftWithCards(["Üks", "Kaks"]);
    expect(tryState(pack, await packFingerprint(db, pack))).toBe("never");

    const fp = await packFingerprint(db, pack);
    expect(await markPackTried(db, pack, fp, new Date("2026-12-16T12:05:00Z"))).toBe("ok");
    const tried = await reload(pack.id);
    expect(tried.triedAt?.toISOString()).toBe("2026-12-16T12:05:00.000Z");
    expect(tryState(tried, await packFingerprint(db, tried))).toBe("ok");

    // the store order, the status and the price are not what a player sees
    await db.update(packs).set({ position: 9, status: "archived", priceCents: 499 }).where(eq(packs.id, pack.id));
    const moved = await reload(pack.id);
    expect(tryState(moved, await packFingerprint(db, moved))).toBe("ok");

    // a card's text is
    await db.update(cards).set({ body: tx("Kaks, muudetud") }).where(eq(cards.packId, pack.id));
    expect(tryState(moved, await packFingerprint(db, moved))).toBe("changed");
  });

  test("a try of an older version is not written down", async () => {
    const pack = await draftWithCards(["Üks"]);
    const before = await packFingerprint(db, pack);
    await db.insert(cards).values({ packId: pack.id, type: "question", position: 1, body: tx("Uus") });
    expect(await markPackTried(db, pack, before)).toBe("changed");
    expect((await reload(pack.id)).triedAt).toBeNull();
  });

  test("the publish dialog gets the state and where to try the pack", async () => {
    const pack = await draftWithCards(["Üks"]);
    const first = await packChecks(db, pack.id);
    expect(first?.tried).toEqual({ state: "never", at: null, href: `/et/play/${pack.slug}` });
    await markPackTried(db, pack, await packFingerprint(db, pack), new Date("2026-12-16T12:05:00Z"));
    const after = await packChecks(db, pack.id);
    expect(after?.tried?.state).toBe("ok");
    expect(after?.tried?.at).toBe("16.12.26, 14:05");
  });

  test("the play page and the admin agree on the fingerprint", async () => {
    const pack = await draftWithCards(["Üks", "Kaks"]);
    const full = (await getPackBySlug(db, pack.slug, { includeHidden: true }))!;
    expect(await packFingerprint(db, full)).toBe(await packFingerprint(db, await reload(pack.id)));
  });
});
