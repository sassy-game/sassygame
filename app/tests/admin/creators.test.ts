import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { createQuickCreator, getCreator, setCreatorActive } from "@/domain/admin/creators";
import { makeTestDb } from "../helpers/db";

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
});
