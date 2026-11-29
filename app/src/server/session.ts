import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { readSession, SESSION_TTL_MS } from "./auth";
import { serverEnv } from "./env";
import { logFailure } from "./log";

// The signed-in person of this request (server components, route handlers, server actions).

/** __Host- (Secure, path /, no domain) on https; a plain name on http://localhost where Secure would still work but __Host- needs https. */
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-sg_session" : "sg_session";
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

/** The signed-in user or null. Cached per request. A failing database reads as signed out (logged). */
export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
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
