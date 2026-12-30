import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { isEmail, normalizeEmail } from "@/domain/email";
import { LOCALES } from "@/i18n/config";
import { safeNext } from "@/lib/safe-next";
import { issueLogin } from "@/server/auth";
import { serverEnv } from "@/server/env";
import { logFailure } from "@/server/log";
import { sameOrigin } from "@/server/origin";
import { mailConfigured } from "@/server/mail";
import { sendLoginMail } from "@/server/mails/send";
import { allow, clientIp } from "@/server/ratelimit";
import { OFFERS_COOKIE, offersCookieOptions } from "@/server/session";

const Body = z.object({
  email: z.string().max(254),
  locale: z.enum(LOCALES),
  /** "I am 18 or older and accept the terms": the form cannot be sent without it. */
  consent: z.literal(true),
  /** The optional "send me offers and news of new games" box (unticked unless the person ticks it). */
  offers: z.boolean().optional(),
  next: z.string().max(500).optional(),
  /**
   * Asked for from the app on the home screen. An iPhone opens a letter's link in the browser, which has its own sign-in:
   * the link would sign in there, use the code up, and leave the app signed out. So the letter has the code alone.
   */
  app: z.boolean().optional(),
});

/** Sends a sign-in e-mail (link + code). Answers the same whether or not the address has an account. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "origin" }, { status: 403 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isEmail(parsed.data.email)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { locale } = parsed.data;
  const email = normalizeEmail(parsed.data.email);
  const env = serverEnv();
  try {
    const db = getDb();
    const ip = clientIp(request.headers);
    if (!(await allow(db, "loginStartIp", ip)) || !(await allow(db, "loginStartIpDay", ip)) || !(await allow(db, "loginStartEmail", email, { hash: true }))) {
      return NextResponse.json({ error: "rate" }, { status: 429 });
    }
    const devMode = !env.production && !mailConfigured();
    if (env.production && !mailConfigured()) return NextResponse.json({ error: "mail" }, { status: 503 });

    const login = await issueLogin(db, email, new Date());
    if (!login) return NextResponse.json({ error: "cap" }, { status: 429 });

    const next = safeNext(parsed.data.next, `/${locale}/account`);
    const link = `${env.SITE_URL}/${locale}/login/confirm?t=${encodeURIComponent(login.token)}&n=${encodeURIComponent(next)}`;
    if (!devMode) {
      const sent = await sendLoginMail(db, { to: email, locale, link: parsed.data.app ? null : link, code: login.code });
      if (!sent.ok) return NextResponse.json({ error: "mail" }, { status: 503 });
    }
    const res = NextResponse.json(devMode ? { ok: true, devCode: login.code, devLink: link } : { ok: true });
    // the offers box stays with this browser, to be read when the sign-in is used here (server/session.ts)
    const offers = parsed.data.offers === true;
    res.cookies.set(OFFERS_COOKIE, offers ? "1" : "", offersCookieOptions(offers));
    return res;
  } catch (e) {
    logFailure("[auth/start]", e);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
