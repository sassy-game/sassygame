import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { loginTokens, pages, sessions, users } from "@/db/schema";
import { CODE_ATTEMPTS, issueLogin, LOGIN_CAP, readSession, redeemCode, redeemLink, SESSION_TTL_MS, TERMS_VERSION, endSession } from "@/server/auth";
import { makeTestDb } from "./helpers/db";

const consent = { locale: "en", ageConfirmed: true, termsAccepted: true } as const;

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe("e-mail sign-in", () => {
  test("a link signs in once, creates the user with consent, and stores only hashes", async () => {
    const login = await issueLogin(db, "  Anna@Example.com ");
    expect(login).not.toBeNull();
    const [row] = await db.select().from(loginTokens).where(eq(loginTokens.email, "anna@example.com"));
    expect(row.tokenHash).not.toContain(login!.token);
    expect(row.codeHash).not.toContain(login!.code);

    const first = await redeemLink(db, login!.token, consent);
    expect(first?.isNew).toBe(true);
    expect(await redeemLink(db, login!.token, consent)).toBeNull();

    const [user] = await db.select().from(users).where(eq(users.email, "anna@example.com"));
    expect(user.locale).toBe("en");
    expect(user.ageConfirmedAt).not.toBeNull();
    expect(user.termsVersion).toBe(TERMS_VERSION);

    const session = await readSession(db, first!.sessionRaw);
    expect(session?.userId).toBe(user.id);
    const [s] = await db.select().from(sessions).where(eq(sessions.userId, user.id));
    expect(s.idHash).not.toBe(first!.sessionRaw);
  });

  test("offers are recorded only when the browser that uses the sign-in ticked the box", async () => {
    // someone else asked for this sign-in: nothing about offers travels with it
    const asked = await issueLogin(db, "offers-a@example.com");
    await redeemLink(db, asked!.token, consent);
    const [a] = await db.select().from(users).where(eq(users.email, "offers-a@example.com"));
    expect(a.offersConsentAt).toBeNull();

    // the person's own browser ticked it (the route reads its cookie into the consent)
    const own = await issueLogin(db, "offers-b@example.com");
    await redeemCode(db, "offers-b@example.com", own!.code, { ...consent, offers: true });
    const [b] = await db.select().from(users).where(eq(users.email, "offers-b@example.com"));
    expect(b.offersConsentAt).not.toBeNull();

    // a later sign-in without the box keeps the earlier yes (the account page's switch turns it off)
    const again = await issueLogin(db, "offers-b@example.com");
    await redeemLink(db, again!.token, consent);
    const [b2] = await db.select().from(users).where(eq(users.email, "offers-b@example.com"));
    expect(b2.offersConsentAt?.getTime()).toBe(b.offersConsentAt?.getTime());
  });

  test("a sign-in accepts the terms page's current version", async () => {
    const first = await issueLogin(db, "terms-reader@example.com");
    await redeemLink(db, first!.token, consent);
    await db.insert(pages).values({ key: "terms", title: { et: "Tingimused" }, body: { et: "…" }, version: 3 });
    try {
      const again = await issueLogin(db, "terms-reader@example.com");
      await redeemLink(db, again!.token, consent);
      const [user] = await db.select().from(users).where(eq(users.email, "terms-reader@example.com"));
      expect(user.termsVersion).toBe(3);
    } finally {
      await db.delete(pages).where(eq(pages.key, "terms"));
    }
  });

  test("a code signs in; wrong codes are counted and end the sign-in after the limit", async () => {
    const login = await issueLogin(db, "ben@example.com");
    const wrong = login!.code === "000000" ? "111111" : "000000";
    for (let i = 0; i < CODE_ATTEMPTS; i++) expect(await redeemCode(db, "ben@example.com", wrong, consent)).toBe("wrong");
    expect(await redeemCode(db, "ben@example.com", login!.code, consent)).toBeNull();

    const again = await issueLogin(db, "ben@example.com");
    const ok = await redeemCode(db, "BEN@example.com", again!.code, consent);
    expect(ok).toMatchObject({ isNew: true });
  });

  test("someone guessing codes cannot lock the owner out: the link still works and the cap ignores used-up sign-ins", async () => {
    const owner = await issueLogin(db, "fay@example.com");
    const wrong = owner!.code === "000000" ? "111111" : "000000";
    for (let i = 0; i < CODE_ATTEMPTS; i++) await redeemCode(db, "fay@example.com", wrong, consent);
    for (let i = 0; i < LOGIN_CAP; i++) expect(await issueLogin(db, "fay@example.com")).not.toBeNull();
    expect(await redeemLink(db, owner!.token, consent)).not.toBeNull();
  });

  test("an expired sign-in does not work", async () => {
    const past = new Date(Date.now() - 31 * 60_000);
    const login = await issueLogin(db, "cleo@example.com", past);
    expect(await redeemLink(db, login!.token, consent)).toBeNull();
  });

  test("an address may have only LOGIN_CAP live sign-ins", async () => {
    for (let i = 0; i < LOGIN_CAP; i++) expect(await issueLogin(db, "dan@example.com")).not.toBeNull();
    expect(await issueLogin(db, "dan@example.com")).toBeNull();
  });

  test("sessions expire, renew after a day, and end on sign-out", async () => {
    const login = await issueLogin(db, "eve@example.com");
    const done = await redeemLink(db, login!.token, consent);
    const raw = done!.sessionRaw;
    const later = new Date(Date.now() + 2 * 86_400_000);
    expect((await readSession(db, raw, later))?.renewed).toBe(true);
    expect(await readSession(db, raw, new Date(later.getTime() + SESSION_TTL_MS + 1000))).toBeNull();
    await endSession(db, raw);
    expect(await readSession(db, raw)).toBeNull();
    expect(await readSession(db, "not a token")).toBeNull();
  });
});
