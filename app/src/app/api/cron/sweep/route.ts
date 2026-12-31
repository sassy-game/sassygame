import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { sweepUnpaidCards } from "@/domain/gift-cards";
import { sweepUnpaidPresents } from "@/domain/presents";
import { sweepPersonalCodes } from "@/domain/reminders";
import { sweepAuth } from "@/server/auth";
import { serverEnv } from "@/server/env";
import { sweepKv } from "@/server/kv";
import { logFailure } from "@/server/log";
import { letterAfterPaid } from "@/server/mails/after-paid";
import { sweepMailLog } from "@/server/mails/send";
import { paymentProvider } from "@/server/payments";
import { recheckWaiting } from "@/server/payments/recheck";
import { isCronRequest } from "../cron-auth";

/** The payment provider may take its time to answer about each waiting order. */
export const maxDuration = 300;

// The daily clean-up (vercel.json schedules it): orders left waiting are asked about at the payment provider (payments/recheck.ts);
// then expired rate-limit rows, sign-ins and sessions, gift cards and presents nobody paid for after two weeks, the reminders'
// personal codes three months after their end, and the log of letters after 400 days. Answers with counts only.

export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), serverEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const db = getDb();
    // first and on its own: what turns out paid must not be swept away with the unpaid. Its failure stops nothing else.
    const payments = await recheckWaiting(db, paymentProvider(), letterAfterPaid).catch((e) => {
      logFailure("[cron/sweep] waiting orders", e);
      return null;
    });
    const [kv, auth, mails, giftCards, presents, codes] = await Promise.all([sweepKv(db), sweepAuth(db), sweepMailLog(db), sweepUnpaidCards(db), sweepUnpaidPresents(db), sweepPersonalCodes(db)]);
    return NextResponse.json({ ok: true, kv, logins: auth.logins, sessions: auth.sessions, mails, giftCards, presents, codes, payments });
  } catch (e) {
    logFailure("[cron/sweep]", e);
    return NextResponse.json({ error: "sweep failed" }, { status: 500 });
  }
}
