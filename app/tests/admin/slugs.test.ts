import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { cards, packs } from "@/db/schema";
import { listCreators, parseCreator, saveCreator } from "@/domain/admin/creators";
import { slugField } from "@/domain/admin/form";
import { moveOnto } from "@/domain/admin/order";
import { createPack, listPacks, movePack, movePackOnto, parsePack, setPackFeatured, updatePack } from "@/domain/admin/packs";
import { parsePost, savePost } from "@/domain/admin/posts";
import { makePack, makeTestDb } from "../helpers/db";
import { makeOrder, packForm } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

function pack(over: Record<string, unknown> = {}) {
  const r = parsePack(packForm(over));
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.value;
}

describe("slug rules", () => {
  test("lowercase letters, digits and single hyphens; trimmed and lowercased", () => {
    expect(slugField.safeParse("  After-Dark ").data).toBe("after-dark");
    expect(slugField.safeParse("pakk2").success).toBe(true);
    for (const bad of ["a", "two words", "ends-", "-starts", "dou--ble", "õhtu", "a/b", "x".repeat(81)]) {
      expect(slugField.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe("pack form", () => {
  test("kind decides world; euros become cents; own colour only when ticked", () => {
    const v = pack({ kind: "this_or_that", price: "4,90", ownAccent: "on", accent: "#C8102E" });
    expect(v).toMatchObject({ kind: "this_or_that", world: "games", priceCents: 490, accent: "#c8102e" });
    expect(pack({ kind: "scenarios", price: "0" })).toMatchObject({ world: "room", priceCents: 0, accent: null });
  });

  test("Estonian title, intensity 1–5, a real price", () => {
    expect(parsePack(packForm({ title: { et: " ", en: "Only English" } }))).toMatchObject({ ok: false, errors: { "title.et": expect.any(String) } });
    expect(parsePack(packForm({ intensity: "6" }))).toMatchObject({ ok: false, errors: { intensity: expect.any(String) } });
    expect(parsePack(packForm({ price: "6,999" }))).toMatchObject({ ok: false, errors: { price: expect.any(String) } });
    expect(parsePack(packForm({ coverKey: "https://elsewhere.example/x.jpg" }))).toMatchObject({ ok: false, errors: { coverKey: expect.any(String) } });
  });

  test("slugs that checkout pages use are refused", () => {
    for (const slug of ["return", "mock", " Return "]) {
      expect(parsePack(packForm({ slug })), slug).toMatchObject({ ok: false, errors: { slug: expect.any(String) } });
    }
  });
});

describe("pack slugs are unique", () => {
  test("creating or renaming to a taken slug is refused", async () => {
    const a = await createPack(db, pack({ slug: "uniq-a" }));
    const b = await createPack(db, pack({ slug: "uniq-b" }));
    expect(a.ok && b.ok).toBe(true);
    expect(await createPack(db, pack({ slug: "UNIQ-A" }))).toMatchObject({ ok: false, errors: { slug: expect.any(String) } });
    if (!b.ok) throw new Error();
    expect(await updatePack(db, b.value.id, pack({ slug: "uniq-a" }))).toMatchObject({ ok: false, errors: { slug: expect.any(String) } });
    // keeping its own slug is fine
    expect(await updatePack(db, b.value.id, pack({ slug: "uniq-b" }))).toMatchObject({ ok: true });
  });

  test("the first publish sets publishedAt and later saves keep it", async () => {
    const created = await createPack(db, pack({ slug: "pub-1" }));
    if (!created.ok) throw new Error();
    const first = new Date("2026-11-01T10:00:00Z");
    await updatePack(db, created.value.id, pack({ slug: "pub-1", status: "published" }), first);
    await updatePack(db, created.value.id, pack({ slug: "pub-1", status: "draft" }), new Date("2026-11-02T10:00:00Z"));
    await updatePack(db, created.value.id, pack({ slug: "pub-1", status: "published" }), new Date("2026-11-03T10:00:00Z"));
    const [row] = await db.select().from(packs).where(eq(packs.id, created.value.id));
    expect(row.publishedAt?.toISOString()).toBe(first.toISOString());
  });

  test("the kind cannot change to one its cards do not fit", async () => {
    const p = await makePack(db, { kind: "this_or_that", world: "games" });
    await db.insert(cards).values({ packId: p.id, type: "choice", optionA: { et: "A" }, optionB: { et: "B" } });
    expect(await updatePack(db, p.id, pack({ slug: p.slug, kind: "questions" }))).toMatchObject({ ok: false, errors: { kind: expect.any(String) } });
    expect(await updatePack(db, p.id, pack({ slug: p.slug, kind: "this_or_that" }))).toMatchObject({ ok: true });
    // the list counts each pack's own cards
    const listed = await listPacks(db);
    expect(listed.find((r) => r.pack.id === p.id)).toMatchObject({ cardCount: 1, scenarioCount: 0 });
    expect(listed.filter((r) => r.pack.id !== p.id).every((r) => r.cardCount === 0)).toBe(true);
  });
});

describe("pack order", () => {
  test("up and down trade places; with a filter, with the neighbour the filter shows", async () => {
    const fresh = await makeTestDb();
    const ids: string[] = [];
    for (const [i, kind] of (["questions", "guess", "questions", "guess"] as const).entries()) {
      const p = await makePack(fresh, { kind, world: kind === "guess" ? "games" : "questions", position: i });
      ids.push(p.id);
    }
    await movePack(fresh, ids[2], "up");
    expect((await listPacks(fresh)).map((r) => r.pack.id)).toEqual([ids[0], ids[2], ids[1], ids[3]]);
    // among the games only: ids[1] and ids[3] trade places, the questions packs stay where they are
    await movePack(fresh, ids[3], "up", { world: "games" });
    expect((await listPacks(fresh)).map((r) => r.pack.id)).toEqual([ids[0], ids[2], ids[3], ids[1]]);
    expect((await listPacks(fresh)).map((r) => r.pack.position)).toEqual([0, 1, 2, 3]);
    // the first cannot go up
    await movePack(fresh, ids[0], "up");
    expect((await listPacks(fresh))[0].pack.id).toBe(ids[0]);
  });

  test("dragged onto another: before it from below, after it from above", () => {
    expect(moveOnto(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"]);
    expect(moveOnto(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(moveOnto(["a", "b"], "a", "a")).toBeNull();
    expect(moveOnto(["a", "b"], "a", "x")).toBeNull();
  });

  test("drag in the list renumbers every pack; the switch and the orders flag", async () => {
    const fresh = await makeTestDb();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push((await makePack(fresh, { position: i * 10 })).id);
    expect(await movePackOnto(fresh, ids[2], ids[0])).toBe(true);
    const rows = await listPacks(fresh);
    expect(rows.map((r) => [r.pack.id, r.pack.position])).toEqual([
      [ids[2], 0],
      [ids[0], 1],
      [ids[1], 2],
    ]);
    expect(await movePackOnto(fresh, ids[1], ids[1])).toBe(false);

    expect(await setPackFeatured(fresh, ids[1], true)).toBe(true);
    await makeOrder(fresh, { packId: ids[0] });
    const after = new Map((await listPacks(fresh)).map((r) => [r.pack.id, r]));
    expect([after.get(ids[1])!.pack.featured, after.get(ids[0])!.hasOrders, after.get(ids[1])!.hasOrders]).toEqual([true, true, false]);
  });
});

describe("other slugs", () => {
  test("posts and creators refuse a taken slug", async () => {
    const post = (slug: string) => {
      const r = parsePost({ slug, title: { et: "Artikkel" }, status: "draft", relatedPackIds: [], publishedOn: "" });
      if (!r.ok) throw new Error(JSON.stringify(r.errors));
      return r.value;
    };
    expect(await savePost(db, null, post("hello"))).toMatchObject({ ok: true });
    expect(await savePost(db, null, post("hello"))).toMatchObject({ ok: false, errors: { slug: expect.any(String) } });

    const creator = (slug: string) => {
      const r = parseCreator({ name: "Anna", slug, email: " Anna@Example.com ", commissionPercent: "15", active: "on", note: "" });
      if (!r.ok) throw new Error(JSON.stringify(r.errors));
      return r.value;
    };
    const first = await saveCreator(db, null, creator("anna"));
    expect(first).toMatchObject({ ok: true });
    const listed = (await listCreators(db)).find((c) => c.creator.slug === "anna");
    expect(listed).toMatchObject({ codes: [], paidOrders: 0 });
    expect(await saveCreator(db, null, creator("anna"))).toMatchObject({ ok: false, errors: { slug: expect.any(String) } });
    expect(creator("anna").email).toBe("anna@example.com");
    expect(parseCreator({ name: "X", slug: "x-y", email: "nope", commissionPercent: "10" })).toMatchObject({ ok: false, errors: { email: expect.any(String) } });
    expect(parseCreator({ name: "X", slug: "x-y", email: "", commissionPercent: "101" })).toMatchObject({ ok: false, errors: { commissionPercent: expect.any(String) } });
  });
});
