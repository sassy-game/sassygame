import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { entitlements, loginTokens, orders, users } from "@/db/schema";
import { grantOrderPack, listOrders, refundOrder } from "@/domain/admin/orders";
import { deleteUser, grantToUser, revokeFromUser, searchUsers, usersDetails } from "@/domain/admin/users";
import { grantPack } from "@/domain/packs";
import { makePack, makeTestDb, makeUser } from "../helpers/db";
import { makeOrder } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const owns = async (userId: string, packId: string) =>
  (await db.select().from(entitlements).where(eq(entitlements.userId, userId))).some((e) => e.packId === packId);

describe("orders", () => {
  test("refund: status refunded and the bought pack is taken away; only a paid order", async () => {
    const pack = await makePack(db, { priceCents: 690 });
    const user = await makeUser(db, "refund@example.com");
    const order = await makeOrder(db, { packId: pack.id, userId: user.id, email: user.email });
    await grantPack(db, user.id, pack.id, "purchase", order.id);

    expect(await refundOrder(db, order.id)).toMatchObject({ ok: true, value: { removed: true } });
    expect((await db.select().from(orders).where(eq(orders.id, order.id)))[0].status).toBe("refunded");
    expect(await owns(user.id, pack.id)).toBe(false);
    expect(await refundOrder(db, order.id)).toMatchObject({ ok: false });
  });

  test("refund keeps a pack the admin gave by hand", async () => {
    const pack = await makePack(db, { priceCents: 690 });
    const user = await makeUser(db, "gift@example.com");
    const order = await makeOrder(db, { packId: pack.id, userId: user.id, email: user.email });
    await grantPack(db, user.id, pack.id, "admin");
    expect(await refundOrder(db, order.id)).toMatchObject({ ok: true, value: { removed: false } });
    expect(await owns(user.id, pack.id)).toBe(true);
  });

  test("manual grant gives the order's pack to its account (source admin)", async () => {
    const pack = await makePack(db, { priceCents: 690 });
    const user = await makeUser(db, "stuck@example.com");
    const order = await makeOrder(db, { packId: pack.id, userId: user.id, email: user.email, status: "pending", paidAt: null });
    expect(await grantOrderPack(db, order.id)).toMatchObject({ ok: true });
    const [e] = await db.select().from(entitlements).where(eq(entitlements.userId, user.id));
    expect(e).toMatchObject({ packId: pack.id, source: "admin", orderId: order.id });

    const orphan = await makeOrder(db, { packId: pack.id, email: "nobody@example.com" });
    expect(await grantOrderPack(db, orphan.id)).toMatchObject({ ok: false });
  });

  test("list by status and by e-mail or reference, literally", async () => {
    const pack = await makePack(db);
    await makeOrder(db, { packId: pack.id, email: "find_me@example.com", reference: "SG-77001", status: "failed" });
    await makeOrder(db, { packId: pack.id, email: "findXme@example.com", reference: "SG-77002" });
    expect((await listOrders(db, { q: "FIND_ME" })).rows.map((r) => r.order.reference)).toEqual(["SG-77001"]);
    expect((await listOrders(db, { q: "sg-7700" })).rows).toHaveLength(2);
    expect((await listOrders(db, { q: "sg-7700", status: "failed" })).rows).toHaveLength(1);
  });

  test("each listed order carries its account and whether the pack is on it", async () => {
    const pack = await makePack(db);
    const linked = await makeUser(db, "linked@example.com");
    const later = await makeUser(db, "later@example.com");
    await makeOrder(db, { packId: pack.id, userId: linked.id, email: linked.email, reference: "SG-78001" });
    // no user on the order: the account made later with the same e-mail is its account
    await makeOrder(db, { packId: pack.id, email: later.email, reference: "SG-78002" });
    await makeOrder(db, { packId: pack.id, email: "nobody@example.com", reference: "SG-78003" });
    await grantPack(db, later.id, pack.id, "admin");

    const rows = (await listOrders(db, { q: "SG-780" })).rows;
    const by = (ref: string) => rows.find((r) => r.order.reference === ref)!;
    expect([by("SG-78001").owner?.email, by("SG-78001").owned]).toEqual(["linked@example.com", null]);
    expect([by("SG-78002").owner?.email, by("SG-78002").owned]).toEqual(["later@example.com", "admin"]);
    expect([by("SG-78003").owner, by("SG-78003").owned]).toEqual([null, null]);
  });
});

describe("users", () => {
  test("search by e-mail; grant and revoke a pack", async () => {
    const user = await makeUser(db, "maria.search@example.com");
    const pack = await makePack(db, { priceCents: 990 });
    expect((await searchUsers(db, "MARIA.SEARCH")).map((r) => r.user.id)).toEqual([user.id]);
    expect(await grantToUser(db, user.id, pack.id)).toMatchObject({ ok: true });
    const [e] = await db.select().from(entitlements).where(eq(entitlements.userId, user.id));
    expect(e.source).toBe("admin");
    expect((await searchUsers(db, "maria.search"))[0].owned).toBe(1);
    await revokeFromUser(db, user.id, pack.id);
    expect(await owns(user.id, pack.id)).toBe(false);
  });

  test("deleting asks for the e-mail; orders keep the e-mail, the account and its sign-ins go", async () => {
    const user = await makeUser(db, "leaving@example.com");
    const pack = await makePack(db, { priceCents: 690 });
    const order = await makeOrder(db, { packId: pack.id, userId: user.id, email: user.email });
    await grantPack(db, user.id, pack.id, "purchase", order.id);
    await db.insert(loginTokens).values({ email: user.email, tokenHash: "t-leaving", codeHash: "c", expiresAt: new Date(Date.now() + 60_000) });

    expect(await deleteUser(db, user.id, "someone@example.com")).toMatchObject({ ok: false, errors: { confirmEmail: expect.any(String) } });
    expect(await deleteUser(db, user.id, " Leaving@Example.com ")).toMatchObject({ ok: true });

    expect(await db.select().from(users).where(eq(users.id, user.id))).toEqual([]);
    expect(await db.select().from(loginTokens).where(eq(loginTokens.email, user.email))).toEqual([]);
    const [kept] = await db.select().from(orders).where(eq(orders.id, order.id));
    expect(kept).toMatchObject({ userId: null, email: "leaving@example.com", status: "paid" });
  });

  test("without a search, the accounts seen last come first", async () => {
    const seen = await makeUser(db, "seen.recently@example.com");
    const never = await makeUser(db, "never.seen@example.com");
    await db.update(users).set({ lastSeenAt: new Date(Date.now() + 60_000) }).where(eq(users.id, seen.id));
    const ids = (await searchUsers(db)).map((r) => r.user.id);
    expect(ids[0]).toBe(seen.id);
    expect(ids.indexOf(never.id)).toBeGreaterThan(0);
  });

  test("a page of accounts gets each one's packs and orders at once", async () => {
    const a = await makeUser(db, "details.a@example.com");
    const b = await makeUser(db, "details.b@example.com");
    const pack = await makePack(db);
    const order = await makeOrder(db, { packId: pack.id, userId: a.id, email: a.email });
    await grantPack(db, a.id, pack.id, "purchase", order.id);

    const d = await usersDetails(db, [a.id, b.id]);
    expect(d.get(a.id)!.owned.map((o) => o.entitlement.packId)).toEqual([pack.id]);
    expect(d.get(a.id)!.orders.map((o) => o.order.id)).toEqual([order.id]);
    expect(d.get(b.id)).toEqual({ owned: [], orders: [] });
    expect((await usersDetails(db, [])).size).toBe(0);
  });
});
