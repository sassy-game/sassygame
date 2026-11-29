import { Resend } from "resend";
import type { Q } from "@/db/client";
import { takeSlot } from "./kv";
import { errorSummary, logNote } from "./log";
import { serverEnv } from "./env";

// Outgoing e-mail through Resend. Without RESEND_API_KEY nothing is sent (local dev) and the caller decides what to show.
// Logs never contain addresses, texts, tokens or provider messages.

export type Mail = { to: string; subject: string; text: string; html?: string; replyTo?: string };
export type MailResult = { ok: true } | { ok: false; reason: "not_configured" | "daily_cap" | "failed" };

/** Resend Free sends 100 a day; the site stops at this many and keeps the rest for a human. */
export const MAIL_DAILY_CAP = 90;
const TIMEOUT_MS = 8000;

export const mailConfigured = () => !!serverEnv().RESEND_API_KEY;

export async function sendMail(db: Q, mail: Mail): Promise<MailResult> {
  const env = serverEnv();
  if (!env.RESEND_API_KEY) {
    logNote("[mail] RESEND_API_KEY is not set: e-mail skipped");
    return { ok: false, reason: "not_configured" };
  }
  const day = new Date().toISOString().slice(0, 10);
  if (!(await takeSlot(db, `mail:${day}`, MAIL_DAILY_CAP, 2 * 86_400))) {
    logNote("[mail] daily cap reached: e-mail skipped");
    return { ok: false, reason: "daily_cap" };
  }
  try {
    const resend = new Resend(env.RESEND_API_KEY);
    const send = resend.emails.send({
      from: env.MAIL_FROM,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      ...(mail.html ? { html: mail.html } : {}),
      ...(mail.replyTo ? { replyTo: mail.replyTo } : {}),
    });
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

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A simple dark branded HTML mail: heading, paragraphs, an optional button and a big code. */
export function mailHtml(opts: { heading: string; paragraphs: string[]; button?: { label: string; href: string }; code?: string; footer: string }) {
  const p = opts.paragraphs.map((t) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#e9e3e6">${esc(t)}</p>`).join("");
  const button = opts.button
    ? `<p style="margin:24px 0"><a href="${esc(opts.button.href)}" style="display:inline-block;background:#c8102e;color:#fff;text-decoration:none;padding:14px 28px;border-radius:999px;font-weight:600">${esc(opts.button.label)}</a></p>`
    : "";
  const code = opts.code
    ? `<p style="margin:8px 0 24px;font-size:32px;letter-spacing:8px;font-weight:700;color:#fff;font-family:ui-monospace,Menlo,monospace">${esc(opts.code)}</p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#0b0809;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#161013;border-radius:20px;padding:32px" cellspacing="0" cellpadding="0"><tr><td>
<p style="margin:0 0 24px;font-size:13px;letter-spacing:4px;color:#e8a0b4;font-weight:700">SASSYGAME</p>
<h1 style="margin:0 0 16px;font-size:24px;color:#fff;font-weight:600">${esc(opts.heading)}</h1>
${p}${button}${code}
<p style="margin:24px 0 0;font-size:12px;color:#8a7f84">${esc(opts.footer)}</p>
</td></tr></table></td></tr></table></body></html>`;
}
