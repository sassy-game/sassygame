import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { cards, discountCodes, pages, posts, scenarios } from "@/db/schema";
import { searchEverywhere, snippet } from "@/domain/admin/search";
import { makePack, makeTestDb, makeUser, tx } from "../helpers/db";
import { makeCreator, makeOrder } from "./helpers";

let db: Db;
let packId: string;
let storyId: string;
beforeAll(async () => {
  db = await makeTestDb();
  const pack = await makePack(db, { slug: "oo-kuum", title: { et: "Öö kuum", en: "Hot night", ru: "Жаркая ночь" } });
  packId = pack.id;
  await db.insert(cards).values([
    { packId, type: "question", body: { et: "Mis on sinu lemmik mälestus meist?", en: "What is your favourite memory of us?", ru: "" } },
    { packId, type: "choice", optionA: { et: "Rand" }, optionB: { et: "Mägi", en: "Mountain" } },
  ]);
  await db.insert(posts).values({ slug: "kuidas-alustada", title: tx("Kuidas alustada"), authorName: "Maria" });
  await db.insert(pages).values({ key: "refunds", title: tx("Tagastus"), body: { et: "Raha tagastame 14 päeva jooksul.", en: "", ru: "" } });
  const user = await makeUser(db, "liis.otsing@example.com");
  await makeOrder(db, { packId, userId: user.id, email: user.email, reference: "SG-OTSI-1" });
  await db.insert(discountCodes).values({ code: "OTSI10", percentOff: 10, note: "Sügise kampaania" });
  await makeCreator(db, { name: "Otsija Olev", slug: "olev" });
  const story = await makePack(db, { slug: "lood", kind: "scenarios", title: tx("Lood") });
  storyId = story.id;
  await db.insert(scenarios).values({
    packId: story.id,
    slug: "hotelliuks",
    title: { et: "Hotelli uks", en: "Hotel door", ru: "" },
    steps: [{ et: "Koputa kolm korda.", en: "Knock three times." }, { et: "Ava uks aeglaselt." }],
  });
});

const kinds = (hits: { kind: string }[]) => hits.map((h) => h.kind);

describe("search everywhere", () => {
  test("nothing under two letters", async () => {
    expect(await searchEverywhere(db, " o ")).toEqual([]);
  });

  test("a pack by any language of its title or by its address", async () => {
    const [hit] = await searchEverywhere(db, "жаркая");
    expect(hit).toMatchObject({ kind: "pack", id: packId, title: "Öö kuum", href: `/admin/packs/${packId}` });
    expect(hit.sub).toContain("/oo-kuum");
    expect(kinds(await searchEverywhere(db, "oo-ku"))).toEqual(["pack"]);
  });

  test("card text in any language, options too, opening the card in its pack", async () => {
    const memory = (await searchEverywhere(db, "favourite")).filter((h) => h.kind === "card");
    expect(memory).toHaveLength(1);
    expect(memory[0].href).toMatch(new RegExp(`^/admin/packs/${packId}#kaart-`));
    expect(memory[0].sub).toBe("Öö kuum");
    expect(memory[0].title).toContain("favourite");
    expect(kinds(await searchEverywhere(db, "mountain"))).toEqual(["card"]);
  });

  test("an article, a legal page by its text or its name", async () => {
    expect((await searchEverywhere(db, "alustada"))[0]).toMatchObject({ kind: "post", title: "Kuidas alustada" });
    expect((await searchEverywhere(db, "14 päeva"))[0]).toMatchObject({ kind: "page", id: "refunds", href: "/admin/pages/refunds" });
    expect((await searchEverywhere(db, "privaat"))[0]).toMatchObject({ kind: "page", id: "privacy", sub: "Õiguslik leht" });
  });

  test("an order by reference or e-mail, a user by e-mail, rows opened in place", async () => {
    const hits = await searchEverywhere(db, "otsi");
    expect(kinds(hits)).toEqual(expect.arrayContaining(["order", "user", "code", "creator"]));
    const order = hits.find((h) => h.kind === "order")!;
    expect(order.href).toMatch(/^\/admin\/orders\?q=SG-OTSI-1#tellimus-/);
    expect(order.sub).toContain("Makstud");
    expect(hits.find((h) => h.kind === "user")!.href).toMatch(/^\/admin\/users\?q=liis\.otsing%40example\.com#konto-/);
    expect(hits.find((h) => h.kind === "code")).toMatchObject({ title: "OTSI10", sub: "Sügise kampaania" });
    expect(hits.find((h) => h.kind === "creator")).toMatchObject({ title: "Otsija Olev", href: expect.stringMatching(/^\/admin\/creators#looja-/) });
  });

  test("a scenario by its title or by the words of a step, opening its editor", async () => {
    const byTitle = await searchEverywhere(db, "hotel door");
    expect(byTitle).toEqual([expect.objectContaining({ kind: "scenario", title: "Hotelli uks", sub: "Lood" })]);
    expect(byTitle[0].href).toMatch(new RegExp(`^/admin/packs/${storyId}/scenarios/`));
    const [byStep] = await searchEverywhere(db, "aeglaselt");
    expect(byStep).toMatchObject({ kind: "scenario", title: "Hotelli uks", sub: "Ava uks aeglaselt." });
    expect(kinds(await searchEverywhere(db, "knock three"))).toEqual(["scenario"]);
  });

  test("a code by its note; % and _ are plain letters", async () => {
    expect(kinds(await searchEverywhere(db, "kampaania"))).toEqual(["code"]);
    expect(await searchEverywhere(db, "%%")).toEqual([]);
  });
});

describe("snippet", () => {
  test("short text whole, long text around the match", () => {
    expect(snippet(["  Lühike   tekst "], "tekst")).toBe("Lühike tekst");
    const long = `${"a ".repeat(60)}KESKEL ${"b ".repeat(60)}`;
    const s = snippet([long], "keskel", 30);
    expect(s).toContain("KESKEL");
    expect(s.startsWith("…") && s.endsWith("…")).toBe(true);
  });
});
