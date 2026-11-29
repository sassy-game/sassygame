import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { getPlayablePack, grantPack, ownedPacks, recentPlays, savePlay } from "@/domain/packs";
import { makePack, makeTestDb, makeUser } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe("archived packs stay with their buyers", () => {
  test("who may open a pack: published everyone, archived its buyers, drafts admins", async () => {
    const buyer = await makeUser(db);
    const other = await makeUser(db);
    const admin = { id: other.id, isAdmin: true };
    const archived = await makePack(db, { status: "archived", priceCents: 490 });
    const draft = await makePack(db, { status: "draft" });
    const live = await makePack(db);
    await grantPack(db, buyer.id, archived.id, "purchase");

    expect((await getPlayablePack(db, live.slug, null))?.id).toBe(live.id);
    expect((await getPlayablePack(db, archived.slug, buyer))?.id).toBe(archived.id);
    expect(await getPlayablePack(db, archived.slug, other)).toBeNull();
    expect(await getPlayablePack(db, archived.slug, null)).toBeNull();
    expect(await getPlayablePack(db, draft.slug, buyer)).toBeNull();
    expect((await getPlayablePack(db, draft.slug, admin))?.id).toBe(draft.id);
  });

  test("an archived pack stays in the buyer's packs and recent plays; a draft does not", async () => {
    const buyer = await makeUser(db);
    const archived = await makePack(db, { status: "archived" });
    const draft = await makePack(db, { status: "draft" });
    for (const p of [archived, draft]) {
      await grantPack(db, buyer.id, p.id, "purchase");
      await savePlay(db, buyer.id, p.id, 3);
    }
    expect((await ownedPacks(db, buyer.id)).map((p) => p.id)).toEqual([archived.id]);
    expect((await recentPlays(db, buyer.id)).map((r) => r.pack.id)).toEqual([archived.id]);
  });
});
