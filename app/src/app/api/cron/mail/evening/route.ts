import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { serverEnv } from "@/server/env";
import { logFailure } from "@/server/log";
import { sendReminders } from "@/server/mails/remind";
import { isCronRequest } from "../../cron-auth";

// The evening's letters (vercel.json: once a day, some time between 16 and 17 UTC, early evening in Estonia): the
// reminders about unfinished purchases, to people who asked for offers. Answers with counts only.

export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), serverEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, reminders: await sendReminders(getDb()) });
  } catch (e) {
    logFailure("[cron/mail/evening]", e);
    return NextResponse.json({ error: "mail run failed" }, { status: 500 });
  }
}
