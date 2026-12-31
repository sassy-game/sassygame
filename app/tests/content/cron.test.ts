import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import type { Db } from "@/db/client";
import { eq } from "drizzle-orm";
import { giftCards, kvEntries, loginTokens, sessions, users } from "@/db/schema";
import { giftCardOfOrder } from "@/domain/gift-cards";
import { placeGiftCardOrder } from "@/domain/orders";
import { resetServerEnv } from "@/server/env";
import { isCronRequest } from "@/app/api/cron/cron-auth";
import { GET as EVENING } from "@/app/api/cron/mail/evening/route";
import { GET } from "@/app/api/cron/sweep/route";
import { GET as OPEN_STOP, POST as STOP } from "@/app/api/mail/stop/route";
import { makeTestDb, makeUser } from "../helpers/db";

// The route reads the database through getDb(); here that is a PGlite.
const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/db/client", () => ({ getDb: () => h.db }));

const SECRET = "test-cron-secret-0123456789";
const saved = process.env.CRON_SECRET;

const call = (authorization?: string) =>
  GET(new Request("http://localhost/api/cron/sweep", { headers: authorization ? { authorization } : {} }));

function setSecret(value: string | undefined) {
  if (value === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = value;
  resetServerEnv();
}

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
  h.db = db;
});

afterEach(() => setSecret(saved));

describe("cron auth", () => {
  test("only the exact bearer secret passes", () => {
    expect(isCronRequest(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(isCronRequest(SECRET, SECRET)).toBe(false);
    expect(isCronRequest(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isCronRequest(`bearer ${SECRET}`, SECRET)).toBe(false);
    expect(isCronRequest(null, SECRET)).toBe(false);
  });

  test("without a configured secret nothing passes, not even an empty bearer", () => {
    expect(isCronRequest("Bearer ", undefined)).toBe(false);
    expect(isCronRequest("Bearer undefined", undefined)).toBe(false);
    expect(isCronRequest("Bearer ", "")).toBe(false);
  });
});

describe("GET /api/cron/sweep", () => {
  test("401 when CRON_SECRET is not set", async () => {
    setSecret(undefined);
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(401);
  });

  test("401 without the header or with a wrong one", async () => {
    setSecret(SECRET);
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
  });

  test("with the secret it sweeps expired rows and returns the counts", async () => {
    setSecret(SECRET);
    const past = new Date(Date.now() - 60_000);
    const future = new Date(Date.now() + 3_600_000);
    const user = await makeUser(db);
    await db.insert(kvEntries).values([
      { key: "rl:old:1", value: "1", expiresAt: past },
      { key: "rl:old:2", value: "1", expiresAt: past },
      { key: "rl:live", value: "1", expiresAt: future },
    ]);
    await db.insert(loginTokens).values({ email: "x@example.com", tokenHash: "t1", codeHash: "c1", expiresAt: past });
    await db.insert(sessions).values([
      { idHash: "s-old", userId: user.id, expiresAt: past },
      { idHash: "s-live", userId: user.id, expiresAt: future },
    ]);

    // two gift cards nobody has paid for: one from today, one from 15 days ago
    const gift = { amountCents: 2500, recipientEmail: "a@example.com", senderName: "Mark", message: null, sendAt: null };
    const [fresh, stale] = [
      await placeGiftCardOrder(db, { user, gift, provider: "mock", locale: "et", prefix: "SG-" }),
      await placeGiftCardOrder(db, { user, gift, provider: "mock", locale: "et", prefix: "SG-" }),
    ];
    await db.update(giftCards).set({ createdAt: new Date(Date.now() - 15 * 86_400_000) }).where(eq(giftCards.orderId, stale.id));

    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, kv: 2, logins: 1, sessions: 1, mails: 0, giftCards: 1, presents: 0, codes: 0, payments: { asked: 0, settled: 0, closed: 0 } });
    expect(await giftCardOfOrder(db, stale.id)).toBeNull();
    expect(await giftCardOfOrder(db, fresh.id)).not.toBeNull();

    expect((await db.select().from(kvEntries)).map((r) => r.key)).toEqual(["rl:live"]);
    expect((await db.select().from(sessions)).map((r) => r.idHash)).toEqual(["s-live"]);
  });
});

describe("GET /api/cron/mail/evening", () => {
  const evening = (authorization?: string) => EVENING(new Request("http://localhost/api/cron/mail/evening", { headers: authorization ? { authorization } : {} }));
  test("only with the secret; answers with counts", async () => {
    setSecret(SECRET);
    expect((await evening()).status).toBe(401);
    expect((await evening("Bearer wrong")).status).toBe(401);
    const res = await evening(`Bearer ${SECRET}`);
    expect(await res.json()).toEqual({ ok: true, reminders: { first: 0, second: 0 } });
  });
});

describe("/api/mail/stop, the mail program's own unsubscribe button", () => {
  const url = (t: string) => `http://localhost/api/mail/stop?t=${t}`;
  const wants = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0].offersConsentAt !== null;

  test("a POST stops that person's offers; opening the address only leads to the page that asks", async () => {
    const user = await makeUser(db);
    await db.update(users).set({ offersConsentAt: new Date() }).where(eq(users.id, user.id));
    const opened = OPEN_STOP(new Request(url(user.mailToken)));
    expect(opened.status).toBe(303);
    expect(opened.headers.get("location")).toBe(`http://localhost/et/offers?t=${user.mailToken}`);
    expect(await wants(user.id)).toBe(true);
    const body = "List-Unsubscribe=One-Click";
    expect((await STOP(new Request(url(crypto.randomUUID()), { method: "POST", body }))).status).toBe(200);
    expect(await wants(user.id)).toBe(true);
    expect((await STOP(new Request(url(user.mailToken), { method: "POST", body }))).status).toBe(200);
    expect(await wants(user.id)).toBe(false);
  });
});
