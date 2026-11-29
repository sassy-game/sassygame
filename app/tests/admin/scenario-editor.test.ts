import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { packs } from "@/db/schema";
import { createDraftScenario, deleteEmptyDraftScenarios, getScenario, listScenarios, updateScenarioPart } from "@/domain/admin/scenarios";
import { scenariosOf } from "@/domain/packs";
import { makePack, makeTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const room = () => makePack(db, { kind: "scenarios", world: "room", status: "draft" });
const texts = (title: string, over: Record<string, unknown> = {}) => ({
  title: { et: title },
  tagline: {},
  intro: {},
  setup: {},
  rules: { et: "Üks\n\n Teine " },
  steps: { et: ["Esimene", ""], en: ["", ""], ru: ["", ""] },
  ...over,
});

describe("scenario drafts", () => {
  test("a new scenario is made at once, last in the pack, untitled", async () => {
    const pack = await room();
    const a = await createDraftScenario(db, pack.id);
    const b = await createDraftScenario(db, pack.id);
    expect((await listScenarios(db, pack.id)).map((s) => s.id)).toEqual([a.id, b.id]);
    const s = (await getScenario(db, pack.id, b.id))!;
    expect([s.title, s.steps, s.position]).toEqual([{}, [], 1]);
    expect(s.slug).toMatch(/^uus-stsenaarium-/);
  });

  test("players do not see a scenario until it has an Estonian title", async () => {
    const pack = await room();
    const { id } = await createDraftScenario(db, pack.id);
    expect(await scenariosOf(db, pack.id)).toEqual([]);
    await updateScenarioPart(db, pack.id, id, "texts", texts("Valmis"));
    expect((await scenariosOf(db, pack.id)).map((s) => s.id)).toEqual([id]);
  });

  test("the texts part saves the steps and rules; the address follows the title until edited by hand", async () => {
    const pack = await room();
    const { id } = await createDraftScenario(db, pack.id);
    expect((await updateScenarioPart(db, pack.id, id, "texts", texts("Hiline öö"))).ok).toBe(true);
    let s = (await getScenario(db, pack.id, id))!;
    expect([s.slug, s.steps, s.rules.et]).toEqual(["hiline-oo", [{ et: "Esimene" }], "Üks\nTeine"]);

    await updateScenarioPart(db, pack.id, id, "texts", texts("Hiline õhtu"));
    expect((await getScenario(db, pack.id, id))!.slug).toBe("hiline-ohtu");

    // the same title in this pack gets "-2"; in another pack it is free
    const twin = await createDraftScenario(db, pack.id);
    await updateScenarioPart(db, pack.id, twin.id, "texts", texts("Hiline õhtu"));
    expect((await getScenario(db, pack.id, twin.id))!.slug).toBe("hiline-ohtu-2");

    expect((await updateScenarioPart(db, pack.id, id, "address", { slug: "oma-aadress" })).ok).toBe(true);
    await updateScenarioPart(db, pack.id, id, "texts", texts("Muu"));
    s = (await getScenario(db, pack.id, id))!;
    expect(s.slug).toBe("oma-aadress");

    expect(await updateScenarioPart(db, pack.id, id, "address", { slug: "hiline-ohtu-2" })).toMatchObject({ ok: false, errors: { slug: expect.any(String) } });
  });

  test("once the pack has been in the store, only a new scenario's placeholder still moves", async () => {
    const pack = await room();
    const { id } = await createDraftScenario(db, pack.id);
    await updateScenarioPart(db, pack.id, id, "texts", texts("Esimene nimi"));
    await db.update(packs).set({ publishedAt: new Date() }).where(eq(packs.id, pack.id));
    await updateScenarioPart(db, pack.id, id, "texts", texts("Teine nimi"));
    expect((await getScenario(db, pack.id, id))!.slug).toBe("esimene-nimi");

    const fresh = await createDraftScenario(db, pack.id);
    await updateScenarioPart(db, pack.id, fresh.id, "texts", texts("Uus lugu"));
    expect((await getScenario(db, pack.id, fresh.id))!.slug).toBe("uus-lugu");
  });

  test("the settings part checks the timer", async () => {
    const pack = await room();
    const { id } = await createDraftScenario(db, pack.id);
    expect(await updateScenarioPart(db, pack.id, id, "settings", { timerMin: "30", timerMax: "10", coverKey: "" })).toMatchObject({
      ok: false,
      errors: { timerMax: expect.any(String) },
    });
    expect((await updateScenarioPart(db, pack.id, id, "settings", { timerMin: "10", timerMax: "30", coverKey: "" })).ok).toBe(true);
    const s = (await getScenario(db, pack.id, id))!;
    expect([s.timerMinMinutes, s.timerMaxMinutes]).toEqual([10, 30]);
  });

  test("empty new scenarios older than an hour go; written ones stay", async () => {
    const pack = await room();
    const now = new Date();
    const old = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const empty = await createDraftScenario(db, pack.id, old);
    const titled = await createDraftScenario(db, pack.id, old);
    await updateScenarioPart(db, pack.id, titled.id, "texts", texts("A"));
    const fresh = await createDraftScenario(db, pack.id, now);
    expect(await deleteEmptyDraftScenarios(db, pack.id, now)).toBe(1);
    expect(await getScenario(db, pack.id, empty.id)).toBeNull();
    expect(await getScenario(db, pack.id, titled.id)).not.toBeNull();
    expect(await getScenario(db, pack.id, fresh.id)).not.toBeNull();
  });
});
