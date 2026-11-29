import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { safeNext } from "@/lib/safe-next";
import { GATE_COOKIE, gateValue } from "@/lib/site-gate";
import { takeSlot } from "@/server/kv";
import { clientIp } from "@/server/ratelimit";
import { safeEqual } from "@/server/token";

/** The staging gate's form (/gate): a right passphrase sets the cookie for 30 days. */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const next = safeNext(form.get("n"), "/");
  const gate = process.env.SITE_GATE?.trim();
  const back = (error: boolean) => NextResponse.redirect(new URL(error ? `/gate?e=1&n=${encodeURIComponent(next)}` : next, request.url), 303);
  if (!gate) return back(false);
  try {
    if (!(await takeSlot(getDb(), `rl:gate:${clientIp(request.headers)}`, 20, 600))) return back(true);
  } catch {
    // No database yet (first staging deploy): the passphrase check still works.
  }
  const given = String(form.get("passphrase") ?? "").trim();
  if (!safeEqual(given, gate)) return back(true);
  const res = back(false);
  res.cookies.set(GATE_COOKIE, await gateValue(gate), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 86_400,
  });
  return res;
}
