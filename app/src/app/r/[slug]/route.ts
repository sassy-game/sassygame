import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { activeCreatorId, REF_COOKIE, REF_MAX_AGE_SEC } from "@/domain/attribution";
import { logFailure } from "@/server/log";

// A creator's personal link: https://<site>/r/<slug>. Remembers the creator for 30 days (the checkout credits the sale to them
// unless a discount code names another creator, src/domain/attribution.ts), then goes home. An unknown or inactive creator just
// goes home. The Location is the relative "/": the browser stays on the host it came to, whatever request.url says behind a proxy.
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const res = new NextResponse(null, { status: 307, headers: { location: "/", "cache-control": "no-store" } });
  try {
    if (await activeCreatorId(getDb(), slug)) {
      res.cookies.set(REF_COOKIE, slug, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: REF_MAX_AGE_SEC,
      });
    }
  } catch (e) {
    logFailure("[r] the creator could not be read", e);
  }
  return res;
}
