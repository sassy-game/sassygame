import { NextResponse } from "next/server";
import { getDb } from "@/db/client";
import { serverEnv } from "@/server/env";
import { logFailure } from "@/server/log";
import { sendCampaigns } from "@/server/mails/campaign";
import { sendDueGiftMails, sendDuePresentMails, sendMissedOrderMails, sendMissedWithdrawalMails } from "@/server/mails/send";
import { isCronRequest } from "../../cron-auth";

// The morning's letters (vercel.json: once a day, some time between 6 and 7 UTC; the plan allows no more often):
// purchase letters that did not go out when the money came, confirmations of a withdrawal that did not either, gift cards and presents whose day it is, and then the owner's own letters
// that are on their way, as many as the day's share allows. Answers with counts only.

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), serverEnv().CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const db = getDb();
    const orders = await sendMissedOrderMails(db);
    const withdrawals = await sendMissedWithdrawalMails(db);
    const gifts = await sendDueGiftMails(db);
    const presents = await sendDuePresentMails(db);
    return NextResponse.json({ ok: true, orders, withdrawals, gifts, presents, campaigns: await sendCampaigns(db) });
  } catch (e) {
    logFailure("[cron/mail/morning]", e);
    return NextResponse.json({ error: "mail run failed" }, { status: 500 });
  }
}
