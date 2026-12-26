import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import type { Db } from "@/db/client";
import { kvEntries, loginTokens, sessions } from "@/db/schema";
import { resetServerEnv } from "@/server/env";
import { isCronRequest } from "@/app/api/cron/cron-auth";
import { GET } from "@/app/api/cron/sweep/route";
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

    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, kv: 2, logins: 1, sessions: 1, mails: 0 });

    expect((await db.select().from(kvEntries)).map((r) => r.key)).toEqual(["rl:live"]);
    expect((await db.select().from(sessions)).map((r) => r.idHash)).toEqual(["s-live"]);
  });
});
