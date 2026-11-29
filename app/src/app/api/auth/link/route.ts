import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { safeNext } from "@/lib/safe-next";
import { redeemLink } from "@/server/auth";
import { serverEnv } from "@/server/env";
import { logFailure } from "@/server/log";
import { sameOrigin } from "@/server/origin";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/session";

// The e-mail's link never signs in by itself: GET only leads to the confirmation page (/<locale>/login/confirm), which shows the
// address and POSTs here. So a link someone else sends you cannot sign you into their account unnoticed, and mail scanners that
// open links do not use up the sign-in.

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const l = q.get("l");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const url = new URL(`/${locale}/login/confirm`, serverEnv().SITE_URL);
  for (const key of ["t", "n"]) {
    const v = q.get(key);
    if (v) url.searchParams.set(key, v);
  }
  const res = NextResponse.redirect(url);
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}

export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const l = String(form?.get("l") ?? "");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const site = serverEnv().SITE_URL;
  const failed = NextResponse.redirect(new URL(`/${locale}/login?e=link`, site), 303);
  if (!form || !sameOrigin(request)) return failed;
  try {
    const login = await redeemLink(getDb(), String(form.get("t") ?? ""), { locale, ageConfirmed: true, termsAccepted: true });
    if (!login) return failed;
    const res = NextResponse.redirect(new URL(safeNext(form.get("n"), `/${locale}/account`), site), 303);
    res.cookies.set(SESSION_COOKIE, login.sessionRaw, sessionCookieOptions());
    return res;
  } catch (e) {
    logFailure("[auth/link]", e);
    return failed;
  }
}
