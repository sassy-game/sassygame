import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { discountCodes } from "@/db/schema";
import { createQuickCreator, deleteCreator, getCreator, listCreators, setCreatorActive } from "@/domain/admin/creators";
import { makePack, makeTestDb } from "../helpers/db";
import { makeCreator, makeOrder } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe("the creators list", () => {
  test("a new creator from the name alone: the address from the name, 10 %, the link working", async () => {
    const r = await createQuickCreator(db, "  Mari Õunapuu ");
    expect(r.ok).toBe(true);
    const row = (await getCreator(db, r.ok ? r.value.id : ""))!;
    expect([row.name, row.slug, row.commissionPercent, row.active, row.email]).toEqual(["Mari Õunapuu", "mari-ounapuu", 10, true, null]);
  });

  test("the same name twice gets the next free address", async () => {
    const a = await createQuickCreator(db, "Podcast Kaks");
    const b = await createQuickCreator(db, "Podcast Kaks");
    const slugs = await Promise.all([a, b].map(async (r) => (await getCreator(db, r.ok ? r.value.id : ""))!.slug));
    expect(slugs).toEqual(["podcast-kaks", "podcast-kaks-2"]);
  });

  test("a name too short or too long is refused", async () => {
    expect(await createQuickCreator(db, " x ")).toMatchObject({ ok: false, errors: { name: expect.any(String) } });
    expect(await createQuickCreator(db, "n".repeat(81))).toMatchObject({ ok: false, errors: { name: expect.any(String) } });
  });

  test("the switch turns the link off and on", async () => {
    const r = await createQuickCreator(db, "Lüliti Looja");
    const id = r.ok ? r.value.id : "";
    expect(await setCreatorActive(db, id, false)).toBe(true);
    expect((await getCreator(db, id))!.active).toBe(false);
    expect(await setCreatorActive(db, "00000000-0000-4000-8000-000000000000", true)).toBe(false);
  });

  test("a creator no order came through can be deleted; their codes stay without a creator", async () => {
    const c = await makeCreator(db);
    const [code] = await db.insert(discountCodes).values({ code: `DEL${Date.now() % 100000}`, percentOff: 10, creatorId: c.id }).returning();
    expect(await deleteCreator(db, c.id)).toMatchObject({ ok: true });
    expect(await getCreator(db, c.id)).toBeNull();
    const [kept] = await db.select().from(discountCodes).where(eq(discountCodes.id, code.id));
    expect(kept.creatorId).toBeNull();
    expect(await deleteCreator(db, c.id)).toMatchObject({ ok: false, errors: { _: expect.any(String) } });
  });

  test("a creator with any order (refunded too) stays, and the list says so", async () => {
    const pack = await makePack(db, { priceCents: 690 });
    const c = await makeCreator(db);
    await makeOrder(db, { packId: pack.id, creatorId: c.id, status: "refunded" });
    expect(await deleteCreator(db, c.id)).toMatchObject({ ok: false, errors: { _: expect.stringContaining("tellimusi") } });
    expect(await getCreator(db, c.id)).not.toBeNull();
    const row = (await listCreators(db)).find((r) => r.creator.id === c.id)!;
    expect([row.hasOrders, row.paidOrders]).toEqual([true, 0]);
  });
});
