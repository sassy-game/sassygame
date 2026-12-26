import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE, localeFromAcceptLanguage } from "@/i18n/config";
import { GATE_COOKIE, gateValue } from "@/lib/site-gate";

// 1. Staging gate: when SITE_GATE (a passphrase) is set, every page and API asks for it first (/gate), except what must work
//    without a browser: the gate itself, the payment provider's notifications, the cron, a mail program's own "unsubscribe", and the packs' covers (a letter
//    shows them in the reader's mail program; their addresses are random and only covers live there).
// 2. Languages: public pages live under /<locale>/… . A page path without a locale gets one: the saved choice (cookie), else
//    the browser's language, else Estonian. /admin, /api, /media, /r/<slug>, /gate, /design (the design review
//    pages, static files in public/design) and /photos (the generated photos of direction F) are not localised.

const GATE_FREE = [/^\/gate$/, /^\/api\/gate$/, /^\/api\/cron\//, /^\/api\/payments\/notify$/, /^\/api\/mail\/stop$/, /^\/media\/covers\//];
const NOT_LOCALISED = /^\/(api|admin|media|r|gate|design|photos)(\/|$)/;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const gate = process.env.SITE_GATE?.trim();
  if (gate && !GATE_FREE.some((re) => re.test(pathname))) {
    if (request.cookies.get(GATE_COOKIE)?.value !== (await gateValue(gate))) {
      if (pathname.startsWith("/api/")) return NextResponse.json({ error: "gate" }, { status: 401 });
      const url = request.nextUrl.clone();
      url.pathname = "/gate";
      url.search = `?n=${encodeURIComponent(pathname + request.nextUrl.search)}`;
      return NextResponse.redirect(url);
    }
  }

  if (NOT_LOCALISED.test(pathname)) return NextResponse.next();
  const first = pathname.split("/")[1] ?? "";
  if (isLocale(first)) return NextResponse.next();

  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(saved) ? saved : localeFromAcceptLanguage(request.headers.get("accept-language"));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except Next's own files and the few public files the browser, the PWA or a chat app's link preview (og/)
  // asks for without a locale and without the gate's cookie, the emoji pictures in the owner's texts (emoji/), the
  // logo (brand/) and the letters' pictures and fonts (mail/).
  // Any other path ("/foo.php" too) gets a locale and ends in the localised 404, so [locale] only ever sees a real locale.
  matcher: ["/((?!_next/|icons/|emoji/|brand/|mail/|og/|sw\\.js$|offline\\.html$|manifest\\.webmanifest$|robots\\.txt$|sitemap\\.xml$|favicon\\.ico$).*)"],
};
