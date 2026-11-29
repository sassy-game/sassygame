import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { sweepAuth } from "@/server/auth";
import { serverEnv } from "@/server/env";
import { sweepKv } from "@/server/kv";
import { logFailure } from "@/server/log";
import { isCronRequest } from "../cron-auth";

// The daily clean-up (vercel.json schedules it): expired rate-limit rows, sign-ins and sessions. Answers with counts only.

export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), serverEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const db = getDb();
    const [kv, auth] = await Promise.all([sweepKv(db), sweepAuth(db)]);
    return NextResponse.json({ ok: true, kv, logins: auth.logins, sessions: auth.sessions });
  } catch (e) {
    logFailure("[cron/sweep]", e);
    return NextResponse.json({ error: "sweep failed" }, { status: 500 });
  }
}
