import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { safeNext } from "@/lib/safe-next";
import { redeemLink } from "@/server/auth";
import { serverEnv } from "@/server/env";
import { logFailure } from "@/server/log";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/session";

/** The link in the sign-in e-mail: starts a session and goes on to `n`. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const l = q.get("l");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const site = serverEnv().SITE_URL;
  const failed = NextResponse.redirect(new URL(`/${locale}/login?e=link`, site));
  try {
    const login = await redeemLink(getDb(), q.get("t") ?? "", { locale, ageConfirmed: true, termsAccepted: true });
    if (!login) return failed;
    const res = NextResponse.redirect(new URL(safeNext(q.get("n"), `/${locale}/account`), site));
    res.cookies.set(SESSION_COOKIE, login.sessionRaw, sessionCookieOptions());
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  } catch (e) {
    logFailure("[auth/link]", e);
    return failed;
  }
}
