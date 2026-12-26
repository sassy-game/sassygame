import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { setOffers } from "@/domain/offers";
import { DEFAULT_LOCALE } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";

// The mail program's own "unsubscribe" button (the List-Unsubscribe headers of an offer letter, RFC 8058): the program
// posts here by itself, without cookies, and the offers stop at once. The answer is the same whether or not the link is
// known. Opened in a browser, it leads to the page that asks first: a GET must change nothing, mail scanners open links.

const token = (request: Request) => new URL(request.url).searchParams.get("t") ?? "";

export async function POST(request: Request) {
  try {
    await setOffers(getDb(), token(request), false);
    return NextResponse.json({ ok: true });
  } catch (e) {
    logFailure("[mail/stop]", e);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}

export function GET(request: Request) {
  return NextResponse.redirect(new URL(routes.offers(DEFAULT_LOCALE, token(request)), request.url), 303);
}
