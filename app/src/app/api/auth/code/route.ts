import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { isEmail, normalizeEmail } from "@/domain/email";
import { LOCALES } from "@/i18n/config";
import { safeNext } from "@/lib/safe-next";
import { redeemCode } from "@/server/auth";
import { logFailure } from "@/server/log";
import { sameOrigin } from "@/server/origin";
import { allow, clientIp, giveBack } from "@/server/ratelimit";
import { OFFERS_COOKIE, offersCookieOptions, SESSION_COOKIE, sessionCookieOptions } from "@/server/session";

const Body = z.object({
  email: z.string().max(254),
  code: z.string().max(12),
  locale: z.enum(LOCALES),
  next: z.string().max(500).optional(),
});

/** The 6-digit code from the sign-in e-mail. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "origin" }, { status: 403 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isEmail(parsed.data.email)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { email, locale } = parsed.data;
  const code = parsed.data.code.replace(/\D/g, "");
  try {
    const db = getDb();
    const address = normalizeEmail(email);
    if (
      !(await allow(db, "loginCodeIp", clientIp(request.headers))) ||
      !(await allow(db, "loginCodeEmail", address, { hash: true })) ||
      // Taken atomically up front and given back below unless the code was wrong: only wrong codes count toward the day.
      !(await allow(db, "loginCodeEmailDay", address, { hash: true }))
    ) {
      return NextResponse.json({ error: "rate" }, { status: 429 });
    }
    const offers = request.cookies.get(OFFERS_COOKIE)?.value === "1";
    const result = await redeemCode(db, email, code, { locale, ageConfirmed: true, termsAccepted: true, offers });
    if (result === "wrong") return NextResponse.json({ error: "wrong" }, { status: 400 });
    await giveBack(db, "loginCodeEmailDay", address, { hash: true });
    if (result === null) return NextResponse.json({ error: "expired" }, { status: 400 });
    const res = NextResponse.json({ ok: true, next: safeNext(parsed.data.next, `/${locale}/account`) });
    res.cookies.set(SESSION_COOKIE, result.sessionRaw, sessionCookieOptions());
    res.cookies.set(OFFERS_COOKIE, "", offersCookieOptions(false));
    return res;
  } catch (e) {
    logFailure("[auth/code]", e);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
