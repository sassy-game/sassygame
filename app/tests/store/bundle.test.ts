import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { entitlements, orderPacks, orders, settings } from "@/db/schema";
import { deletePack, packInUse } from "@/domain/admin/packs";
import { getOrder, grantOrderPack, listOrders, refundOrder } from "@/domain/admin/orders";
import { salesSince } from "@/domain/best-sellers";
import {
  BUNDLE_DEFAULTS,
  bundleOffer,
  bundleTotals,
  loadBundleSettings,
  onlyChoices,
  parseBundleSettings,
  pickable,
  resolvePicks,
  saveBundleForm,
  saveBundleSettings,
  separateRange,
  storeOffer,
} from "@/domain/bundle";
import { markPaid, paidOrdersOf, placeBundleOrder } from "@/domain/orders";
import { grantPack } from "@/domain/packs";
import { makePack, makeTestDb, makeUser } from "../helpers/db";

let db: Db;
let P: Record<"q" | "qFree" | "g1" | "g2" | "g3" | "r", Awaited<ReturnType<typeof makePack>>>;

beforeAll(async () => {
  db = await makeTestDb();
  P = {
    q: await makePack(db, { slug: "after", priceCents: 690, position: 1 }),
    qFree: await makePack(db, { slug: "first", priceCents: 0, position: 0 }),
    g1: await makePack(db, { slug: "date", world: "games", kind: "challenge", priceCents: 490, position: 2 }),
    g2: await makePack(db, { slug: "dare", world: "games", kind: "challenge", priceCents: 590, position: 3 }),
    g3: await makePack(db, { slug: "surp", world: "games", kind: "surprise", priceCents: 390, position: 4 }),
    r: await makePack(db, { slug: "room", world: "room", kind: "scenarios", priceCents: 990, position: 5 }),
  };
  // a draft is never offered
  await makePack(db, { slug: "draft", world: "room", kind: "scenarios", priceCents: 500, status: "draft" });
});

beforeEach(async () => {
  await db.delete(settings).where(eq(settings.key, "bundle"));
});

const slugsOf = (offer: Awaited<ReturnType<typeof bundleOffer>>) => offer.worlds.map((w) => w.options.map((o) => o.pack.slug));
const granted = (userId: string) => db.select().from(entitlements).where(eq(entitlements.userId, userId));

describe("the settings", () => {
  test("nothing stored: the defaults (on, 20 €, Kolm maailma)", async () => {
    expect(await loadBundleSettings(db)).toEqual(BUNDLE_DEFAULTS);
  });

  test("a broken value falls back to its default, the rest is kept", () => {
    const s = parseBundleSettings({ enabled: false, priceCents: -5, title: "nope", excluded: ["not-an-id"] });
    expect(s.enabled).toBe(false);
    expect(s.priceCents).toBe(BUNDLE_DEFAULTS.priceCents);
    expect(s.title).toEqual(BUNDLE_DEFAULTS.title);
    expect(s.excluded).toEqual([]);
  });
});

describe("the offer", () => {
  test("per world, the published paid packs in store order; free packs and drafts are not in it", async () => {
    const offer = await bundleOffer(db, null);
    expect(offer.available).toBe(true);
    expect(offer.worlds.map((w) => w.world)).toEqual(["questions", "games", "room"]);
    expect(slugsOf(offer)).toEqual([["after"], ["date", "dare", "surp"], ["room"]]);
    expect(onlyChoices(offer)).toEqual({ questions: "after", room: "room" });
    expect(separateRange(offer)).toEqual({ min: 690 + 390 + 990, max: 690 + 590 + 990 });
  });

  test("a pack the owner left out is not offered", async () => {
    await saveBundleSettings(db, { ...BUNDLE_DEFAULTS, excluded: [P.g3.id] });
    expect(slugsOf(await bundleOffer(db, null))[1]).toEqual(["date", "dare"]);
  });

  test("off: not available", async () => {
    await saveBundleSettings(db, { ...BUNDLE_DEFAULTS, enabled: false });
    expect((await bundleOffer(db, null)).available).toBe(false);
  });

  test("owned packs are marked; when one world has nothing left to pick, there is no offer for this person", async () => {
    const user = await makeUser(db);
    await grantPack(db, user.id, P.g2.id, "admin");
    let offer = await bundleOffer(db, user.id);
    expect(offer.available).toBe(true);
    expect(offer.worlds[1].options.find((o) => o.pack.id === P.g2.id)?.owned).toBe(true);
    expect(pickable(offer, P.g2.id)).toBe(false);
    expect(pickable(offer, P.g1.id)).toBe(true);

    await grantPack(db, user.id, P.r.id, "admin");
    offer = await bundleOffer(db, user.id);
    expect(offer.available).toBe(false);
    expect(pickable(offer, P.g1.id)).toBe(false);
  });

  test("the store keeps showing the offer to someone who has every pack of a world, only to give", async () => {
    const user = await makeUser(db);
    expect(await storeOffer(db, null)).toMatchObject({ giftOnly: false, offer: { available: true } });
    expect(await storeOffer(db, user.id)).toMatchObject({ giftOnly: false });

    await grantPack(db, user.id, P.r.id, "admin");
    const gift = await storeOffer(db, user.id);
    expect(gift).toMatchObject({ giftOnly: true, offer: { available: true } });
    // as a gift every pack can be picked, their own too
    expect(resolvePicks(gift!.offer, ["after", "dare", "room"])?.length).toBe(3);

    await saveBundleSettings(db, { ...BUNDLE_DEFAULTS, enabled: false });
    expect(await storeOffer(db, user.id)).toBeNull();
    expect(await storeOffer(db, null)).toBeNull();
  });
});

describe("picks and price", () => {
  test("exactly one pick per world, in world order", async () => {
    const offer = await bundleOffer(db, null);
    expect(resolvePicks(offer, ["room", "dare", "after"])?.map((p) => p.slug)).toEqual(["after", "dare", "room"]);
    expect(resolvePicks(offer, ["after", "dare"])).toBeNull();
    expect(resolvePicks(offer, ["after", "dare", "date", "room"])).toBeNull();
    expect(resolvePicks(offer, ["after", "first", "room"])).toBeNull();
    expect(resolvePicks(offer, ["after", "dare", "room", "room"])?.length).toBe(3);
  });

  test("a pick the person already owns is refused", async () => {
    const user = await makeUser(db);
    await grantPack(db, user.id, P.g2.id, "admin");
    expect(resolvePicks(await bundleOffer(db, user.id), ["after", "dare", "room"])).toBeNull();
  });

  test("the bundle never costs more than the three separately", () => {
    expect(bundleTotals(2000, [{ priceCents: 690 }, { priceCents: 590 }, { priceCents: 990 }])).toEqual({ separateCents: 2270, priceCents: 2000, savedCents: 270 });
    expect(bundleTotals(2500, [{ priceCents: 690 }, { priceCents: 390 }, { priceCents: 990 }])).toEqual({ separateCents: 2070, priceCents: 2070, savedCents: 0 });
  });
});

describe("buying the bundle", () => {
  async function bought() {
    const user = await makeUser(db);
    const result = await placeBundleOrder(db, { user, packs: [P.q, P.g2, P.r], bundlePriceCents: 2000, provider: "mock", locale: "et", prefix: "SG-" });
    if (result.kind !== "pending") throw new Error("expected a pending order");
    return { user, order: result.order };
  }

  test("one pending order with no pack of its own, its three packs with their own prices, no code", async () => {
    const { order } = await bought();
    expect(order).toMatchObject({ packId: null, status: "pending", priceCents: 2000, discountCents: 0, amountCents: 2000, discountCodeId: null, discountCode: null });
    const rows = await db.select().from(orderPacks).where(eq(orderPacks.orderId, order.id));
    expect(rows.map((r) => [r.packId, r.priceCents]).sort()).toEqual([[P.q.id, 690], [P.g2.id, 590], [P.r.id, 990]].sort());
  });

  test("paying grants all three, once", async () => {
    const { user, order } = await bought();
    expect(await markPaid(db, order.reference, { amountCents: order.amountCents, currency: "EUR" })).toMatchObject({ kind: "paid" });
    expect(await markPaid(db, order.reference, { amountCents: order.amountCents, currency: "EUR" })).toMatchObject({ kind: "already" });
    const got = await granted(user.id);
    expect(got.map((e) => e.packId).sort()).toEqual([P.q.id, P.g2.id, P.r.id].sort());
    expect(got.every((e) => e.source === "purchase" && e.orderId === order.id)).toBe(true);

    const [history] = await paidOrdersOf(db, user.id);
    expect(history).toMatchObject({ bundle: true, amountCents: 2000 });
    expect(history.packs.map((p) => p.slug)).toEqual(["after", "dare", "room"]);
  });

  test("owning one of the three already: nothing is created", async () => {
    const user = await makeUser(db);
    await grantPack(db, user.id, P.r.id, "admin");
    expect(await placeBundleOrder(db, { user, packs: [P.q, P.g2, P.r], bundlePriceCents: 2000, provider: "mock", locale: "et", prefix: "SG-" })).toEqual({ kind: "owned" });
    expect(await db.select().from(orders).where(eq(orders.userId, user.id))).toHaveLength(0);
  });

  test("the sum is the price when the three cost less than the bundle", async () => {
    const user = await makeUser(db);
    const r = await placeBundleOrder(db, { user, packs: [P.q, P.g3, P.r], bundlePriceCents: 2500, provider: "mock", locale: "et", prefix: "SG-" });
    expect(r.kind === "pending" && r.order.amountCents).toBe(690 + 390 + 990);
  });

  test("each pack of a paid bundle counts as a sale of it", async () => {
    const before = await salesSince(db, new Date(0));
    const { order } = await bought();
    await markPaid(db, order.reference, { amountCents: order.amountCents, currency: "EUR" });
    const after = await salesSince(db, new Date(0));
    for (const p of [P.q, P.g2, P.r]) expect((after.get(p.id) ?? 0) - (before.get(p.id) ?? 0)).toBe(1);
  });

  test("a pack in a bundle order cannot be deleted", async () => {
    await bought();
    expect(await packInUse(db, P.g2.id)).toBe(true);
    expect(await deletePack(db, P.g2.id)).toMatchObject({ ok: false });
  });

  test("nor one somebody has on their account without any order; one nobody has can", async () => {
    const pack = await makePack(db, { priceCents: 0, status: "draft" });
    const user = await makeUser(db);
    await grantPack(db, user.id, pack.id, "free");
    expect(await deletePack(db, pack.id)).toMatchObject({ ok: false });
    await db.delete(entitlements).where(eq(entitlements.packId, pack.id));
    expect(await deletePack(db, pack.id)).toMatchObject({ ok: true });
  });
});

describe("the admin's orders", () => {
  test("the list and one order name the bundle's three packs", async () => {
    const user = await makeUser(db, "bundle-list@example.com");
    const r = await placeBundleOrder(db, { user, packs: [P.q, P.g1, P.r], bundlePriceCents: 2000, provider: "mock", locale: "et", prefix: "SG-" });
    if (r.kind !== "pending") throw new Error("expected pending");
    const { rows } = await listOrders(db, { q: r.order.reference });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ bundle: true, owner: { id: user.id }, owned: null });
    expect(rows[0].packs.map((p) => p.slug)).toEqual(["after", "date", "room"]);
    expect((await getOrder(db, r.order.id))?.packs).toHaveLength(3);
  });

  test("granting by hand gives all three; a refund takes all three back", async () => {
    const user = await makeUser(db);
    const r = await placeBundleOrder(db, { user, packs: [P.q, P.g1, P.r], bundlePriceCents: 2000, provider: "mock", locale: "et", prefix: "SG-" });
    if (r.kind !== "pending") throw new Error("expected pending");
    expect(await grantOrderPack(db, r.order.id)).toMatchObject({ ok: true, message: "Pakid antud." });
    expect(await granted(user.id)).toHaveLength(3);
    await db.delete(entitlements).where(eq(entitlements.userId, user.id));

    await markPaid(db, r.order.reference, { amountCents: r.order.amountCents, currency: "EUR" });
    expect(await refundOrder(db, r.order.id)).toMatchObject({ ok: true, value: { removed: true } });
    expect(await granted(user.id)).toHaveLength(0);
    const [row] = await db.select().from(orders).where(and(eq(orders.id, r.order.id), eq(orders.status, "refunded")));
    expect(row).toBeTruthy();
  });
});

describe("the admin's forms", () => {
  test("settings: on or off, the price, title and text", async () => {
    expect(await saveBundleForm(db, "settings", { priceCents: "18,50", title: { et: "Kolm", en: "Three" }, text: { et: "Tekst" } })).toMatchObject({ ok: true });
    expect(await loadBundleSettings(db)).toMatchObject({ enabled: false, priceCents: 1850, title: { et: "Kolm", en: "Three" }, text: { et: "Tekst" } });
    expect(await saveBundleForm(db, "settings", { enabled: "on", priceCents: "0", title: { et: "Kolm" } })).toMatchObject({ ok: false });
    expect(await saveBundleForm(db, "settings", { enabled: "on", priceCents: "20", title: { et: "" } })).toMatchObject({ ok: false });
  });

  test("settings: the slogan on the store's red card, per language, and its default", async () => {
    expect(parseBundleSettings({}).slogan).toEqual(BUNDLE_DEFAULTS.slogan);
    expect(BUNDLE_DEFAULTS.slogan.et).toBe("Õhtu kolmes vaatuses");
    expect(await saveBundleForm(db, "settings", { priceCents: "19,90", title: { et: "Kolm" }, slogan: { et: "Üks õhtu", ru: "Один вечер" } })).toMatchObject({ ok: true });
    expect(await loadBundleSettings(db)).toMatchObject({ priceCents: 1990, slogan: { et: "Üks õhtu", ru: "Один вечер" } });
    expect(await saveBundleForm(db, "settings", { priceCents: "19,90", title: { et: "Kolm" }, slogan: { et: "x".repeat(61) } })).toMatchObject({ ok: false });
  });

  test("packs: the ones not ticked are left out; packs not for sale now keep their place", async () => {
    const ghost = "00000000-0000-4000-8000-000000000000";
    await saveBundleSettings(db, { ...BUNDLE_DEFAULTS, excluded: [ghost] });
    expect(await saveBundleForm(db, "packs", { included: [P.q.id, P.g1.id, P.g2.id, P.r.id] })).toMatchObject({ ok: true });
    expect((await loadBundleSettings(db)).excluded.sort()).toEqual([ghost, P.g3.id].sort());
    expect(await saveBundleForm(db, "packs", {})).toMatchObject({ ok: true });
    expect((await bundleOffer(db, null)).available).toBe(false);
  });
});
