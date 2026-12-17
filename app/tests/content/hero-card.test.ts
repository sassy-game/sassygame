import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { cards, packs } from "@/db/schema";
import { LINE_MAX, pickHeroCard } from "@/domain/hero-card";
import { makePack, makeTestDb, tx } from "../helpers/db";

let db: Db;
beforeEach(async () => {
  db = await makeTestDb();
});

type Row = { type: "question" | "challenge" | "task" | "choice"; body: ReturnType<typeof tx>; level?: number };
async function packWith(rows: Row[], status: "published" | "draft" = "published") {
  const pack = await makePack(db, { kind: "challenge", status, title: tx("Julge veidi", "Dare a little", "Смелее") });
  await db.insert(cards).values(rows.map((r, i) => ({ packId: pack.id, position: i, level: 1, ...r })));
  return pack;
}

describe("the home page card", () => {
  test("picks a short line in the visitor's language from a published pack, with its place in the pack", async () => {
    await packWith([
      { type: "question", body: tx("Mis on su lemmik hommik?") }, // a light question: not for the first screen
      { type: "choice", body: tx("Tee või kohv?") }, // needs its two options
      { type: "challenge", body: tx("Liiga pikk. ".repeat(10)) }, // does not fit the card
      { type: "task", body: { et: "Suudle mind aeglaselt.", en: "", ru: "" } }, // no English
      { type: "challenge", body: tx("Riieta mind lahti ainult sõnadega.", "Undress me with words only.", "Раздень меня словами.") },
    ]);
    await packWith([{ type: "challenge", body: tx("Mustand, pole veel poes.") }], "draft");

    for (let i = 0; i < 5; i++) {
      const card = await pickHeroCard(db, "en");
      expect(card).toMatchObject({ type: "challenge", line: "Undress me with words only.", n: 5, total: 5 });
      expect(card?.pack.title.en).toBe("Dare a little");
    }
    expect((await pickHeroCard(db, "ru"))?.line).toBe("Раздень меня словами.");
  });

  test("a deeper question counts; nothing that fits means no card", async () => {
    expect(await pickHeroCard(db, "et")).toBeNull();
    await packWith([{ type: "question", level: 3, body: tx("Mida tahtsid esimesel õhtul teha, aga ei teinud?") }]);
    expect((await pickHeroCard(db, "et"))?.type).toBe("question");
  });

  test("from a paid pack, only a card inside its free preview", async () => {
    const paid = await makePack(db, { kind: "challenge", priceCents: 990, previewCount: 1, title: tx("Tasuline") });
    await db.insert(cards).values([
      { packId: paid.id, position: 0, type: "choice", body: tx("Eelvaates, aga valik.") },
      { packId: paid.id, position: 1, type: "challenge", body: tx("Ostjatele: seda ei näe keegi tasuta.") },
    ]);
    expect(await pickHeroCard(db, "et")).toBeNull();
    await db.update(packs).set({ previewCount: 2 }).where(eq(packs.id, paid.id));
    expect((await pickHeroCard(db, "et"))?.line).toBe("Ostjatele: seda ei näe keegi tasuta.");
  });

  test("the longest line that fits is exactly LINE_MAX characters", async () => {
    await packWith([{ type: "task", body: tx("x".repeat(LINE_MAX + 1)) }]);
    expect(await pickHeroCard(db, "et")).toBeNull();
    await packWith([{ type: "task", body: tx("y".repeat(LINE_MAX)) }]);
    expect((await pickHeroCard(db, "et"))?.line).toHaveLength(LINE_MAX);
  });
});
