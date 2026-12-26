import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { serverEnv } from "@/server/env";
import { logFailure } from "@/server/log";
import { sendMissedOrderMails } from "@/server/mails/send";
import { isCronRequest } from "../../cron-auth";

// The morning's letters (vercel.json: once a day, some time between 6 and 7 UTC; the plan allows no more often):
// purchase letters that did not go out when the money came. Answers with counts only.

export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), serverEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, orders: await sendMissedOrderMails(getDb()) });
  } catch (e) {
    logFailure("[cron/mail/morning]", e);
    return NextResponse.json({ error: "mail run failed" }, { status: 500 });
  }
}
