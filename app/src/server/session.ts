import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { LOGIN_TTL_MS, readSession, SESSION_TTL_MS } from "./auth";
import { serverEnv } from "./env";
import { logFailure } from "./log";

// The signed-in person of this request (server components, route handlers, server actions).

/** __Host- (Secure, path /, no domain) on https; a plain name on http://localhost where Secure would still work but __Host- needs https. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-sg_session" : "sg_session";
/**
 * The optional "offers and news" box was ticked on this browser's sign-in form (set by /api/auth/start, read and cleared
 * when the sign-in is used here, by link or by code). Kept in the browser that ticked it, never with the sign-in: anyone
 * can ask for a sign-in for any address, so only the person's own browser may say yes for them. A link opened in another
 * browser signs in without it; the account page's switch turns offers on.
 */
export const OFFERS_COOKIE = process.env.NODE_ENV === "production" ? "__Host-sg_offers" : "sg_offers";
export const offersCookieOptions = (on: boolean) =>
  ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: on ? Math.floor(LOGIN_TTL_MS / 1000) : 0,
  }) as const;
/** Set when the visitor confirmed being 18+ (src/components/age-gate.tsx). */
export const AGE_COOKIE = "sg_age";

export const sessionCookieOptions = () =>
  ({
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  }) as const;

export type CurrentUser = typeof users.$inferSelect & { isAdmin: boolean };

export const isAdminEmail = (email: string) => serverEnv().ADMIN_EMAILS.includes(email.toLowerCase());

/** The signed-in user or null, cached per request. Throws when the database does not answer: that is not "signed out". */
export const readUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const db = getDb();
  const session = await readSession(db, raw);
  if (!session) return null;
  const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  if (!user) return null;
  if (session.renewed) {
    try {
      jar.set(SESSION_COOKIE, raw, sessionCookieOptions());
    } catch {
      // Server components cannot set cookies; the next route handler or action call does.
    }
  }
  return { ...user, isAdmin: isAdminEmail(user.email) };
});

/** The signed-in user or null. Cached per request. A failing database reads as signed out (logged). */
export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  try {
    return await readUser();
  } catch (e) {
    logFailure("[session] reading the session failed", e);
    return null;
  }
});

/** Has this visitor confirmed 18+ (cookie, or a signed-in account that did)? */
export async function ageConfirmed(): Promise<boolean> {
  const jar = await cookies();
  if (jar.get(AGE_COOKIE)?.value === "1") return true;
  const user = await currentUser();
  return !!user?.ageConfirmedAt;
}
