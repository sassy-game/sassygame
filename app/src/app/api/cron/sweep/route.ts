import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { sweepUnpaidCards } from "@/domain/gift-cards";
import { sweepUnpaidPresents } from "@/domain/presents";
import { sweepPersonalCodes } from "@/domain/reminders";
import { sweepAuth } from "@/server/auth";
import { serverEnv } from "@/server/env";
import { sweepKv } from "@/server/kv";
import { logFailure } from "@/server/log";
import { sweepMailLog } from "@/server/mails/send";
import { isCronRequest } from "../cron-auth";

// The daily clean-up (vercel.json schedules it): expired rate-limit rows, sign-ins and sessions, gift cards and presents nobody paid
// for after two weeks, the reminders' personal codes three months after their end, and the log of letters after 400 days. Answers with counts only.

export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), serverEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const db = getDb();
    const [kv, auth, mails, giftCards, presents, codes] = await Promise.all([sweepKv(db), sweepAuth(db), sweepMailLog(db), sweepUnpaidCards(db), sweepUnpaidPresents(db), sweepPersonalCodes(db)]);
    return NextResponse.json({ ok: true, kv, logins: auth.logins, sessions: auth.sessions, mails, giftCards, presents, codes });
  } catch (e) {
    logFailure("[cron/sweep]", e);
    return NextResponse.json({ error: "sweep failed" }, { status: 500 });
  }
}
