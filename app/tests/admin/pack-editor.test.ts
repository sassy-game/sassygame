import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { packs } from "@/db/schema";
import { addCard } from "@/domain/admin/cards";
import { createDraftPack, deleteEmptyDraftPacks, getPack, slugFromTitle, updatePackPart } from "@/domain/admin/packs";
import { canPublish, packChecks, setPackStatus } from "@/domain/admin/publish";
import { makePack, makeTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const texts = (et: string, en = "") => ({ title: { et, en, ru: "" } });

describe("slugFromTitle", () => {
  test("Estonian letters fold, everything else becomes single hyphens", () => {
    expect(slugFromTitle("Õhtu ääres: küsimused!")).toBe("ohtu-aares-kusimused");
    expect(slugFromTitle("  ...  ")).toBe("");
    expect(slugFromTitle("Žanr & šampus")).toBe("zanr-sampus");
  });
});

describe("drafts", () => {
  test("a draft is made at once, of its kind and world, hidden, last", async () => {
    const { id } = await createDraftPack(db, "this_or_that");
    const p = (await getPack(db, id))!;
    expect([p.kind, p.world, p.status, p.title]).toEqual(["this_or_that", "games", "draft", {}]);
    expect(p.slug).toMatch(/^uus-pakk-/);
  });

  test("the address follows the Estonian title until it is edited by hand, and never after the first publish", async () => {
    const { id } = await createDraftPack(db, "questions");
    expect((await updatePackPart(db, id, "texts", texts("Pikk õhtu"))).ok).toBe(true);
    expect((await getPack(db, id))!.slug).toBe("pikk-ohtu");
    await updatePackPart(db, id, "texts", texts("Pikk öö"));
    expect((await getPack(db, id))!.slug).toBe("pikk-oo");

    // another pack with the same title gets "-2"
    const other = await createDraftPack(db, "questions");
    await updatePackPart(db, other.id, "texts", texts("Pikk öö"));
    expect((await getPack(db, other.id))!.slug).toBe("pikk-oo-2");
    // a numbered address still follows its title
    await updatePackPart(db, other.id, "texts", texts("Teine öö"));
    expect((await getPack(db, other.id))!.slug).toBe("teine-oo");

    // by hand: it stays
    expect((await updatePackPart(db, id, "address", { slug: "minu-aadress" })).ok).toBe(true);
    await updatePackPart(db, id, "texts", texts("Hoopis muu"));
    expect((await getPack(db, id))!.slug).toBe("minu-aadress");

    // published once: the address no longer moves
    const shop = await createDraftPack(db, "questions");
    await updatePackPart(db, shop.id, "texts", texts("Poes"));
    await db.update(packs).set({ publishedAt: new Date() }).where(eq(packs.id, shop.id));
    await updatePackPart(db, shop.id, "texts", texts("Poes juba"));
    expect((await getPack(db, shop.id))!.slug).toBe("poes");
  });

  test("a part refuses what is wrong and keeps the rest", async () => {
    const { id } = await createDraftPack(db, "questions");
    const r = await updatePackPart(db, id, "texts", texts(""));
    expect(!r.ok && r.errors["title.et"]).toBeTruthy();
    const taken = await makePack(db, { slug: "votab-ara" });
    expect(taken.slug).toBe("votab-ara");
    const s = await updatePackPart(db, id, "address", { slug: "votab-ara" });
    expect(!s.ok && s.errors.slug).toMatch(/kasutusel/);
  });

  test("settings: price in euros; a kind change allowed when the cards fit, refused when they do not", async () => {
    const { id } = await createDraftPack(db, "questions");
    const settings = { kind: "questions", intensity: "3", price: "6,90", previewCount: "2", featured: "on", coverKey: "" };
    expect((await updatePackPart(db, id, "settings", settings)).ok).toBe(true);
    const p = (await getPack(db, id))!;
    expect([p.priceCents, p.intensity, p.featured]).toEqual([690, 3, true]);
    await addCard(db, id, { type: "question", level: 1, body: { et: "Küsimus" }, optionA: {}, optionB: {} });
    // a question also plays in CHALLENGES (one mixed deck)
    expect((await updatePackPart(db, id, "settings", { ...settings, kind: "this_or_that" })).ok).toBe(true);
    await addCard(db, id, { type: "choice", level: 1, body: {}, optionA: { et: "A" }, optionB: { et: "B" } });
    const r = await updatePackPart(db, id, "settings", { ...settings, kind: "questions" });
    expect(!r.ok && r.errors.kind).toMatch(/Tüüpi ei saa muuta/);
  });

  test("empty drafts older than an hour go; anything with a title or a card stays", async () => {
    const t0 = new Date("2026-11-01T10:00:00Z");
    const empty = await createDraftPack(db, "questions", t0);
    const titled = await createDraftPack(db, "questions", t0);
    await updatePackPart(db, titled.id, "texts", texts("Pealkirjaga"));
    const carded = await createDraftPack(db, "questions", t0);
    await addCard(db, carded.id, { type: "question", level: 1, body: { et: "K" }, optionA: {}, optionB: {} });
    const fresh = await createDraftPack(db, "questions", new Date("2026-11-01T10:50:00Z"));

    await deleteEmptyDraftPacks(db, new Date("2026-11-01T11:30:00Z"));
    expect(await getPack(db, empty.id)).toBeNull();
    for (const p of [titled, carded, fresh]) expect(await getPack(db, p.id)).not.toBeNull();
  });
});

describe("publishing", () => {
  test("checks: title, address, content, Estonian on every card; warnings for cover and translations", async () => {
    const { id } = await createDraftPack(db, "questions");
    let c = (await packChecks(db, id))!;
    expect(canPublish(c)).toBe(false);
    expect(c.must.filter((m) => !m.ok).map((m) => m.text)).toEqual(["Eestikeelne pealkiri puudub", "Aadress tuleb pealkirjast: kirjuta enne pealkiri", "Ühtegi kaarti pole"]);

    await updatePackPart(db, id, "texts", texts("Avaldamiseks", "To publish"));
    await addCard(db, id, { type: "question", level: 1, body: { et: "Üks", en: "One" }, optionA: {}, optionB: {} });
    await addCard(db, id, { type: "question", level: 1, body: { et: "Kaks" }, optionA: {}, optionB: {} });
    c = (await packChecks(db, id))!;
    expect(canPublish(c)).toBe(true);
    expect(c.warn).toEqual([
      "Kaanepilti pole: poes näidatakse maailma värvi.",
      "Inglise tekst puudub: 1 kaart. Neile näidatakse eesti teksti.",
      "Vene tekst puudub: pealkiri, 2 kaarti. Neile näidatakse eesti teksti.",
    ]);
  });

  test("the status changes only when the checks hold; the first publish date stays", async () => {
    const { id } = await createDraftPack(db, "questions");
    const refused = await setPackStatus(db, id, "published");
    expect(!refused.ok && refused.errors._).toBe("Ei saa avaldada: eestikeelne pealkiri puudub.");

    await updatePackPart(db, id, "texts", texts("Valmis"));
    await addCard(db, id, { type: "question", level: 1, body: { et: "K" }, optionA: {}, optionB: {} });
    const first = new Date("2026-11-02T08:00:00Z");
    expect((await setPackStatus(db, id, "published", first)).ok).toBe(true);
    expect((await setPackStatus(db, id, "archived")).ok).toBe(true);
    expect((await setPackStatus(db, id, "published", new Date("2026-11-20T08:00:00Z"))).ok).toBe(true);
    const p = (await getPack(db, id))!;
    expect([p.status, p.publishedAt?.toISOString()]).toEqual(["published", first.toISOString()]);
  });
});
