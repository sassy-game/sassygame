import { Resend } from "resend";
import type { Q } from "@/db/client";
import { serverEnv, type ServerEnv } from "./env";
import { countOf, takeSlot } from "./kv";
import { errorSummary, logNote } from "./log";

// Outgoing e-mail through Resend. Without RESEND_API_KEY nothing is sent (local dev) and the caller decides what to show.
// Logs never contain addresses, texts, tokens or provider messages.
//
// The day's count: every letter is counted against one limit, and what can be done without stops first. Offers stop well
// before it, so a campaign in the morning never costs someone their sign-in code in the evening. Sign-in letters, which
// anyone can ask for, stop a little before it, so a flood of them never costs a buyer their purchase letter. A purchase
// letter that meets the limit itself goes out with the next morning's run (server/mails/send.ts). The confirmation of a
// withdrawal is a purchase letter when it goes to the order's own address. To any other address, which anyone can type on
// an open page, it stops with the offers: a flood of them never costs someone their sign-in code.

export type Mail = { to: string; subject: string; text: string; html?: string; replyTo?: string; headers?: Record<string, string> };
export type MailResult = { ok: true } | { ok: false; reason: "not_configured" | "daily_cap" | "failed" };
export type MailShare = "offer" | "campaign" | "login" | "withdrawal";
export type MailOptions = {
  /**
   * Whose share of the day it takes: an offer's, a campaign's (an offer to everyone, which leaves the evening's reminders
   * their room), a sign-in's, or that of a withdrawal's confirmation to an address no order was bought with; without one,
   * the whole limit (a purchase letter).
   */
  share?: MailShare;
  /** The same key within a day is delivered once, however often it is sent. */
  key?: string;
};

const TIMEOUT_MS = 8000;

export const mailConfigured = () => !!serverEnv().RESEND_API_KEY;

/**
 * The day's limit (MAIL_DAILY_CAP, 90: Resend Free sends 100), how much of it offers leave alone (30, a third of a small
 * limit, a fifth of a large one), how much of that is for purchase letters only (a tenth), and how much of the offers'
 * own share a campaign leaves for the reminders (a tenth).
 */
export function mailBudget(env: Pick<ServerEnv, "MAIL_DAILY_CAP"> = serverEnv()): { cap: number; reserve: number; purchases: number; reminders: number } {
  const typed = Number(env.MAIL_DAILY_CAP);
  const cap = Number.isInteger(typed) && typed > 0 ? typed : 90;
  return { cap, reserve: Math.max(Math.min(30, Math.floor(cap / 3)), Math.floor(cap / 5)), purchases: Math.floor(cap / 10), reminders: Math.floor(cap / 10) };
}

/** How many letters may have gone out today for one of this share still to go. */
export function mailLimit(share: MailShare | undefined, { cap, reserve, purchases, reminders } = mailBudget()): number {
  if (share === "campaign") return cap - reserve - reminders;
  return share === "offer" || share === "withdrawal" ? cap - reserve : share === "login" ? cap - purchases : cap;
}

/** Resend's day is the UTC day. */
const dayKey = (now: Date) => `mail:${now.toISOString().slice(0, 10)}`;

export const mailsToday = (db: Q, now = new Date()) => countOf(db, dayKey(now), now);

export async function sendMail(db: Q, mail: Mail, opts: MailOptions = {}): Promise<MailResult> {
  const env = serverEnv();
  if (!env.RESEND_API_KEY) {
    logNote("[mail] RESEND_API_KEY is not set: e-mail skipped");
    return { ok: false, reason: "not_configured" };
  }
  if (!(await takeSlot(db, dayKey(new Date()), mailLimit(opts.share, mailBudget(env)), 2 * 86_400))) {
    logNote(`[mail] the day's limit is reached (${opts.share ?? "purchase"}): e-mail held back`);
    return { ok: false, reason: "daily_cap" };
  }
  try {
    const resend = new Resend(env.RESEND_API_KEY);
    const send = resend.emails.send(
      {
        from: env.MAIL_FROM,
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
        ...(mail.html ? { html: mail.html } : {}),
        ...(mail.replyTo ? { replyTo: mail.replyTo } : {}),
        ...(mail.headers ? { headers: mail.headers } : {}),
      },
      opts.key ? { idempotencyKey: opts.key } : undefined,
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS)));
    const { error } = await Promise.race([send, timeout]).finally(() => clearTimeout(timer));
    if (error) {
      logNote(`[mail] Resend refused: ${errorSummary(error)}`);
      return { ok: false, reason: "failed" };
    }
    return { ok: true };
  } catch (e) {
    logNote(`[mail] send failed: ${errorSummary(e)}`);
    return { ok: false, reason: "failed" };
  }
}
