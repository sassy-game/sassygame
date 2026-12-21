import { and, count, eq, gt, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Db } from "@/db/client";
import type * as schema from "@/db/schema";
import { loginTokens, pages, sessions, users } from "@/db/schema";
import { normalizeEmail } from "@/domain/email";
import type { Locale } from "@/i18n/config";
import { isTokenShape, newToken, sha256 } from "./token";

// E-mail sign-in: one mail carries a link and a 6-digit code (either works, once). No passwords. Players and the admin use the
// same accounts; the admin is whoever's address is in ADMIN_EMAILS. Tables keep only hashes of tokens, codes and session ids.

export const LOGIN_TTL_MS = 30 * 60_000;
export const SESSION_TTL_MS = 180 * 86_400_000;
export const CODE_ATTEMPTS = 5;
/** Live (unused, unexpired) sign-ins one address may have at a time. */
export const LOGIN_CAP = 3;
/** Renew a session's expiry at most once a day. */
const RENEW_AFTER_MS = 86_400_000;
/** The terms version a sign-in accepts while the terms page does not exist yet. */
export const TERMS_VERSION = 1;

/**
 * The version of the terms a sign-in accepts now: the `terms` page's version, which the admin raises with "materiaalne
 * muudatus". Every sign-in ticks the consent box, so a person with an older version accepts the current one on their next
 * sign-in.
 */
export async function currentTermsVersion(db: Db): Promise<number> {
  const [row] = await db.select({ version: pages.version }).from(pages).where(eq(pages.key, "terms")).limit(1);
  return row?.version ?? TERMS_VERSION;
}

/** What a sign-in records about the person on the way in. */
/**
 * What the person agreed to on the form. `offers`: the optional "offers and news" box, read from the browser that asked
 * for the sign-in (OFFERS_COOKIE, server/session.ts) and never from the sign-in itself: anyone can ask for a sign-in for
 * any address, so a choice stored with it would let someone tick the box for another person.
 */
export type Consent = { locale: Locale; ageConfirmed: true; termsAccepted: true; offers?: boolean };

export type Login = { sessionRaw: string; userId: string; isNew: boolean };

const tx = <T>(db: Db, fn: (t: Db) => Promise<T>) =>
  (db as PostgresJsDatabase<typeof schema>).transaction((t) => fn(t as unknown as Db));

/** Serialises everything that counts or starts a sign-in for one address until the transaction ends. */
async function lockAddress(t: Db, address: string): Promise<void> {
  await t.execute(sql`select pg_advisory_xact_lock(hashtext(${"login:" + address}))`);
}

/** Six digits, uniform (rejection sampling). */
function sixDigits(): string {
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a);
  while (a[0] >= 4_294_000_000);
  return String(a[0] % 1_000_000).padStart(6, "0");
}

const codeHashOf = (tokenHash: string, code: string) => sha256(`${tokenHash}:${code}`);

/** A sign-in for `email` (link token + code), or null when the address already has LOGIN_CAP live ones. */
export async function issueLogin(db: Db, email: string, now = new Date()): Promise<{ token: string; code: string } | null> {
  const address = normalizeEmail(email);
  return tx(db, async (t) => {
    await lockAddress(t, address);
    await t.delete(loginTokens).where(lt(loginTokens.expiresAt, now));
    const [{ n }] = await t
      .select({ n: count() })
      .from(loginTokens)
      // Sign-ins whose code is used up do not count: wrong guesses by someone else must not lock the owner out.
      .where(and(eq(loginTokens.email, address), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, now), lt(loginTokens.attempts, CODE_ATTEMPTS)));
    if (n >= LOGIN_CAP) return null;
    const token = newToken();
    const code = sixDigits();
    const tokenHash = await sha256(token);
    await t.insert(loginTokens).values({
      email: address,
      tokenHash,
      codeHash: await codeHashOf(tokenHash, code),
      expiresAt: new Date(now.getTime() + LOGIN_TTL_MS),
    });
    return { token, code };
  });
}

/**
 * Creates the user if new, records consent, starts a session. `consent.offers`: this browser's form asked for offers and
 * news (an unticked box changes nothing: the switch on the account page turns them off).
 */
async function startSession(t: Db, address: string, now: Date, consent: Consent): Promise<Login> {
  const offers = consent.offers === true;
  const [existing] = await t.select().from(users).where(eq(users.email, address)).limit(1);
  const termsVersion = await currentTermsVersion(t);
  const user =
    existing ??
    (
      await t
        .insert(users)
        .values({ email: address, locale: consent.locale, ageConfirmedAt: now, termsAcceptedAt: now, termsVersion, offersConsentAt: offers ? now : null })
        .returning()
    )[0];
  if (existing) {
    await t
      .update(users)
      .set({
        lastSeenAt: now,
        ageConfirmedAt: existing.ageConfirmedAt ?? now,
        ...(existing.termsVersion !== termsVersion ? { termsAcceptedAt: now, termsVersion } : {}),
        ...(offers && !existing.offersConsentAt ? { offersConsentAt: now } : {}),
      })
      .where(eq(users.id, existing.id));
  }
  const sessionRaw = newToken();
  await t.insert(sessions).values({
    idHash: await sha256(sessionRaw),
    userId: user.id,
    createdAt: now,
    renewedAt: now,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
  });
  return { sessionRaw, userId: user.id, isNew: !existing };
}

/** The address a live sign-in link belongs to (the confirmation page shows it before the link is used); null when not live. */
export async function linkAddress(db: Db, token: string, now = new Date()): Promise<string | null> {
  if (!isTokenShape(token)) return null;
  const [row] = await db
    .select({ email: loginTokens.email })
    .from(loginTokens)
    .where(and(eq(loginTokens.tokenHash, await sha256(token)), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, now)))
    .limit(1);
  return row?.email ?? null;
}

/**
 * The session for a sign-in link (once). Null: unknown, used or expired. Wrong code guesses do not end the link: only the person
 * with the mailbox has it, and it must keep working when someone else is guessing the code.
 */
export async function redeemLink(db: Db, token: string, consent: Consent, now = new Date()): Promise<Login | null> {
  if (!isTokenShape(token)) return null;
  return tx(db, async (t) => {
    const tokenHash = await sha256(token);
    const [peek] = await t.select({ email: loginTokens.email }).from(loginTokens).where(eq(loginTokens.tokenHash, tokenHash)).limit(1);
    if (!peek) return null;
    await lockAddress(t, peek.email);
    const [row] = await t
      .update(loginTokens)
      .set({ usedAt: now })
      .where(
        and(eq(loginTokens.tokenHash, tokenHash), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, now)),
      )
      .returning();
    return row ? startSession(t, row.email, now, consent) : null;
  });
}

/** The session for a right code; "wrong" (an attempt counted on every live sign-in of the address); null when none is live. */
export async function redeemCode(db: Db, email: string, code: string, consent: Consent, now = new Date()): Promise<Login | "wrong" | null> {
  const address = normalizeEmail(email);
  if (!/^\d{6}$/.test(code)) return "wrong";
  return tx(db, async (t) => {
    await lockAddress(t, address);
    const live = await t
      .select()
      .from(loginTokens)
      .where(
        and(eq(loginTokens.email, address), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, now), lt(loginTokens.attempts, CODE_ATTEMPTS)),
      );
    if (!live.length) return null;
    for (const row of live) {
      if ((await codeHashOf(row.tokenHash, code)) === row.codeHash) {
        await t.update(loginTokens).set({ usedAt: now }).where(eq(loginTokens.id, row.id));
        return startSession(t, address, now, consent);
      }
    }
    await t
      .update(loginTokens)
      .set({ attempts: sql`${loginTokens.attempts} + 1` })
      .where(inArray(loginTokens.id, live.map((r) => r.id)));
    return "wrong";
  });
}

/** The user of a session cookie value; `renewed` = the expiry moved, so the caller sends the cookie again. */
export async function readSession(db: Db, raw: string | undefined, now = new Date()): Promise<{ userId: string; renewed: boolean } | null> {
  if (!isTokenShape(raw)) return null;
  const idHash = await sha256(raw);
  const [row] = await db.select().from(sessions).where(eq(sessions.idHash, idHash)).limit(1);
  if (!row || row.expiresAt <= now) return null;
  let renewed = false;
  if (now.getTime() - row.renewedAt.getTime() > RENEW_AFTER_MS) {
    await db
      .update(sessions)
      .set({ renewedAt: now, expiresAt: new Date(now.getTime() + SESSION_TTL_MS) })
      .where(eq(sessions.idHash, idHash));
    await db.update(users).set({ lastSeenAt: now }).where(eq(users.id, row.userId));
    renewed = true;
  }
  return { userId: row.userId, renewed };
}

export async function endSession(db: Db, raw: string | undefined): Promise<void> {
  if (!isTokenShape(raw)) return;
  await db.delete(sessions).where(eq(sessions.idHash, await sha256(raw)));
}

/** Ends every session of a user (sign out everywhere, account deletion). */
export async function endAllSessions(db: Db, userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

/** The daily sweep: expired sign-ins and sessions. Returns counts only. */
export async function sweepAuth(db: Db, now = new Date()): Promise<{ logins: number; sessions: number }> {
  const q = db as PostgresJsDatabase<typeof schema>;
  const one = { one: sql<number>`1` };
  const [l, s] = await Promise.all([
    q.delete(loginTokens).where(or(lte(loginTokens.expiresAt, now), lt(loginTokens.createdAt, new Date(now.getTime() - 86_400_000)))).returning(one),
    q.delete(sessions).where(lte(sessions.expiresAt, now)).returning(one),
  ]);
  return { logins: l.length, sessions: s.length };
}
