import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { entitlements, orders } from "@/db/schema";
import { placeOrder, type Order } from "@/domain/orders";
import { paymentProvider } from "@/server/payments";
import { JwtError, signHs256, verifyHs256 } from "@/server/payments/jwt";
import { mockProvider } from "@/server/payments/mock";
import { montonioClient, montonioConfig, montonioProvider, SANDBOX_BASE, LIVE_BASE, toCents, type MontonioConfig } from "@/server/payments/montonio";
import { handleNotify, returnView } from "@/server/payments/routes";
import { makePack, makeTestDb, makeUser } from "../helpers/db";

const SECRET = "test-secret-key-not-a-real-one";
const config: MontonioConfig = { accessKey: "test-access-key", secretKey: SECRET, baseUrl: SANDBOX_BASE, live: false };

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

/** What Montonio would sign for an order: its decoded order token. */
const orderToken = (order: Pick<Order, "reference">, claims: Record<string, unknown> = {}, secret = SECRET, opts: { expiresInSeconds?: number; nowSec?: number } = { expiresInSeconds: 600 }) =>
  signHs256({ uuid: "mt-uuid-1", accessKey: config.accessKey, merchantReference: order.reference, paymentStatus: "PAID", grandTotal: 6.9, currency: "EUR", ...claims }, secret, opts);

type FetchCall = { url: string; init?: RequestInit };
/** A Montonio stand-in: records the calls and answers with `answer`. */
function fakeFetch(answer: (call: FetchCall) => Response | Promise<Response>) {
  const calls: FetchCall[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), init };
    calls.push(call);
    return answer(call);
  }) as typeof fetch;
  return { calls, impl };
}

const provider = (impl?: typeof fetch) => montonioProvider({ client: montonioClient(config, impl ?? fakeFetch(() => new Response("", { status: 500 })).impl), referencePrefix: "SG-", siteUrl: "https://sassygame.example" });

async function montonioOrder(priceCents = 690) {
  const user = await makeUser(db);
  const pack = await makePack(db, { priceCents });
  const r = await placeOrder(db, { user, pack, provider: "montonio", locale: "en", prefix: "SG-" });
  if (r.kind !== "pending") throw new Error(r.kind);
  return { user, pack, order: r.order };
}

const notify = (body: unknown, p = provider()) =>
  handleNotify(new Request("https://sassygame.example/api/payments/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { db, provider: p });

const statusOf = async (id: string) => (await db.select({ s: orders.status }).from(orders).where(eq(orders.id, id)))[0].s;
const grants = (userId: string, packId: string) => db.select().from(entitlements).where(and(eq(entitlements.userId, userId), eq(entitlements.packId, packId)));

describe("HS256 JWT", () => {
  test("sign and verify round trip", () => {
    const token = signHs256({ merchantReference: "SG-12345678", grandTotal: 6.9 }, SECRET, { expiresInSeconds: 600, nowSec: 1_000 });
    const { claims, expired } = verifyHs256(token, SECRET, { nowSec: 1_100 });
    expect(claims).toMatchObject({ merchantReference: "SG-12345678", grandTotal: 6.9, iat: 1_000, exp: 1_600 });
    expect(expired).toBe(false);
    expect(verifyHs256(token, SECRET, { nowSec: 1_661 }).expired).toBe(true);
  });

  test("a bad signature, a tampered payload, alg none and garbage are refused", () => {
    const token = signHs256({ merchantReference: "SG-12345678", grandTotal: 6.9 }, SECRET);
    const code = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return e instanceof JwtError ? e.code : "other";
      }
      return "accepted";
    };
    expect(code(() => verifyHs256(token, "another-secret"))).toBe("signature");
    const [h, , s] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ merchantReference: "SG-12345678", grandTotal: 0.01 })).toString("base64url");
    expect(code(() => verifyHs256(`${h}.${forged}.${s}`, SECRET))).toBe("signature");
    const none = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    expect(code(() => verifyHs256(`${none}.${forged}.`, SECRET))).toBe("alg");
    expect(code(() => verifyHs256("not-a-token", SECRET))).toBe("malformed");
  });

  test("euros are read exactly", () => {
    expect(toCents(6.9)).toBe(690);
    expect(toCents("6.90")).toBe(690);
    expect(toCents(99.99)).toBe(9999);
    expect(toCents(6.905)).toBeNull();
    expect(toCents("6,90")).toBeNull();
    expect(toCents(-1)).toBeNull();
  });
});

describe("Montonio webhook", () => {
  test("a signed PAID token pays the order and grants the pack; a retry changes nothing", async () => {
    const { user, pack, order } = await montonioOrder();
    const res = await notify({ orderToken: orderToken(order) });
    expect(res.status).toBe(200);
    expect(await statusOf(order.id)).toBe("paid");
    expect(await grants(user.id, pack.id)).toHaveLength(1);

    expect((await notify({ orderToken: orderToken(order) })).status).toBe(200);
    expect(await grants(user.id, pack.id)).toHaveLength(1);
  });

  test("a bad signature is a 400 and pays nothing", async () => {
    const { user, pack, order } = await montonioOrder();
    expect((await notify({ orderToken: orderToken(order, {}, "someone-elses-secret") })).status).toBe(400);
    expect((await notify({ nothing: true })).status).toBe(400);
    expect(await statusOf(order.id)).toBe("pending");
    expect(await grants(user.id, pack.id)).toHaveLength(0);
  });

  test("a wrong amount is refused: the order stays pending, no pack", async () => {
    const { user, pack, order } = await montonioOrder();
    const res = await notify({ orderToken: orderToken(order, { grandTotal: 0.69 }) });
    expect(res.status).toBe(200); // understood, so Montonio stops retrying; logged for a manual check
    expect(await statusOf(order.id)).toBe("pending");
    expect(await grants(user.id, pack.id)).toHaveLength(0);
  });

  test("ABANDONED fails a pending order", async () => {
    const { order } = await montonioOrder();
    expect((await notify({ orderToken: orderToken(order, { paymentStatus: "ABANDONED" }) })).status).toBe(200);
    expect(await statusOf(order.id)).toBe("failed");
  });

  test("a token in doubt (another access key, or expired) is confirmed with GET /orders; no answer is a 503", async () => {
    const { order } = await montonioOrder();
    const down = fakeFetch(() => new Response("", { status: 502 }));
    const old = orderToken(order, {}, SECRET, { expiresInSeconds: 600, nowSec: Math.floor(Date.now() / 1000) - 7200 });
    expect((await notify({ orderToken: old }, provider(down.impl))).status).toBe(503);
    expect(await statusOf(order.id)).toBe("pending");

    const up = fakeFetch(() => Response.json({ uuid: "mt-uuid-1", merchantReference: order.reference, paymentStatus: "PAID", grandTotal: "6.90", currency: "EUR" }));
    expect((await notify({ orderToken: orderToken(order, { accessKey: "other" }) }, provider(up.impl))).status).toBe(200);
    expect(up.calls[0].url).toBe(`${SANDBOX_BASE}/orders/mt-uuid-1`);
    expect(new Headers(up.calls[0].init?.headers).get("authorization")).toMatch(/^Bearer ey/);
    expect(await statusOf(order.id)).toBe("paid");
  });

  test("an order of another environment's prefix, or another provider's, is left alone", async () => {
    expect((await notify({ orderToken: orderToken({ reference: "XX-12345678" }) })).status).toBe(200);
    const user = await makeUser(db);
    const pack = await makePack(db, { priceCents: 690 });
    const r = await placeOrder(db, { user, pack, provider: "mock", locale: "et", prefix: "SG-" });
    if (r.kind !== "pending") throw new Error(r.kind);
    expect((await notify({ orderToken: orderToken(r.order) })).status).toBe(200);
    expect(await statusOf(r.order.id)).toBe("pending");
  });

  test("the mock has no webhook", async () => {
    expect((await notify({ orderToken: "x" }, mockProvider({ referencePrefix: "SG-" }))).status).toBe(404);
    expect((await notify({ orderToken: "x" }, null as never)).status).toBe(404);
  });
});

describe("Montonio return and order creation", () => {
  test("the return verifies and settles the token, and shows the order to its owner only", async () => {
    const { user, order } = await montonioOrder();
    const params = new URLSearchParams({ "order-token": orderToken(order) });
    const mine = await returnView(db, provider(), params, user.id);
    expect(mine.status).toBe("paid");
    expect(mine.order?.id).toBe(order.id);
    const someoneElse = await returnView(db, provider(), params, (await makeUser(db)).id);
    expect(someoneElse).toEqual({ status: "paid", order: null });
    expect((await returnView(db, provider(), new URLSearchParams({ ref: order.reference }), null)).status).toBe("unknown");
    expect((await returnView(db, provider(), new URLSearchParams({ "order-token": "garbage" }), user.id)).status).toBe("unknown");
  });

  test("createPayment posts a signed order for the stored amount and returns Montonio's page", async () => {
    const { order } = await montonioOrder(621);
    const fake = fakeFetch(() => Response.json({ uuid: "mt-new", paymentUrl: "https://sandbox-stargate.montonio.com/pay/mt-new" }));
    const start = await provider(fake.impl).createPayment(order);
    expect(start).toEqual({ redirectUrl: "https://sandbox-stargate.montonio.com/pay/mt-new", providerOrderId: "mt-new" });
    expect(fake.calls[0].url).toBe(`${SANDBOX_BASE}/orders`);
    const { data } = JSON.parse(String(fake.calls[0].init?.body)) as { data: string };
    const { claims } = verifyHs256(data, SECRET);
    expect(claims).toMatchObject({
      accessKey: config.accessKey,
      merchantReference: order.reference,
      grandTotal: 6.21,
      currency: "EUR",
      locale: "en",
      returnUrl: "https://sassygame.example/en/checkout/return",
      notificationUrl: "https://sassygame.example/api/payments/notify",
      payment: { method: "paymentInitiation", amount: 6.21, currency: "EUR" },
    });
    expect(claims.payment).not.toHaveProperty("preferredProvider");
  });

  test("a payment page that is not https is refused", async () => {
    const { order } = await montonioOrder();
    const fake = fakeFetch(() => Response.json({ uuid: "mt-x", paymentUrl: "http://evil.example/pay" }));
    await expect(provider(fake.impl).createPayment(order)).rejects.toThrow(/bad_response/);
  });
});

describe("choosing the provider", () => {
  const base = { SITE_URL: "https://sassygame.example", production: false } as const;
  const keys = { MONTONIO_ACCESS_KEY: "a", MONTONIO_SECRET_KEY: "s" };

  test("the mock only when PAYMENT_PROVIDER=mock, and never on a public production site", () => {
    expect(paymentProvider({ ...base, PAYMENT_PROVIDER: "mock" })?.name).toBe("mock");
    expect(paymentProvider({ ...base, production: true, PAYMENT_PROVIDER: "mock", SITE_GATE: "letmein" })?.name).toBe("mock");
    expect(paymentProvider({ ...base, production: true, PAYMENT_PROVIDER: "mock" })).toBeNull();
    expect(paymentProvider({ ...base, PAYMENT_PROVIDER: "Mock" })).toBeNull();
    expect(paymentProvider({ ...base })).toBeNull();
  });

  test("Montonio with both keys; sandbox unless MONTONIO_ENV says live", () => {
    expect(paymentProvider({ ...base, ...keys })?.name).toBe("montonio");
    expect(paymentProvider({ ...base, ...keys, PAYMENT_PROVIDER: "montonio" })?.name).toBe("montonio");
    expect(paymentProvider({ ...base, MONTONIO_ACCESS_KEY: "a" })).toBeNull();
    expect(paymentProvider({ ...base, ...keys, MONTONIO_REFERENCE_PREFIX: "bad prefix" })).toBeNull();
    expect(montonioConfig(keys)?.baseUrl).toBe(SANDBOX_BASE);
    expect(montonioConfig({ ...keys, MONTONIO_ENV: "live" })?.baseUrl).toBe(LIVE_BASE);
    expect(montonioConfig({ ...keys, MONTONIO_ENV: "production" })?.baseUrl).toBe(LIVE_BASE);
  });
});
