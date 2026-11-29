import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { endSession } from "@/server/auth";
import { logFailure } from "@/server/log";
import { sameOrigin } from "@/server/origin";
import { SESSION_COOKIE } from "@/server/session";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "origin" }, { status: 403 });
  const res = NextResponse.json({ ok: true });
  try {
    await endSession(getDb(), request.cookies.get(SESSION_COOKIE)?.value);
  } catch (e) {
    logFailure("[auth/logout]", e);
  }
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0, httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" });
  return res;
}
