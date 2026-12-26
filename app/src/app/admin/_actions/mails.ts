"use server";

import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/admin/action-result";
import { formObject } from "@/domain/admin/form";
import { isMailKind, loadMailSettings, parseMailTexts, saveCompany, saveMailTexts } from "@/domain/mails";
import { isReminderKind, saveReminderForm, switchReminder } from "@/domain/reminders";
import { isLocale } from "@/i18n/config";
import { logFailure } from "@/server/log";
import { sendMail } from "@/server/mail";
import { replyTo } from "@/server/mails/letters";
import { sampleLetter } from "@/server/mails/sample";
import { allow } from "@/server/ratelimit";
import { adminAction, invalid, toResult } from "../_lib/action";
import { requireAdmin } from "../_lib/guard";

// Kirjad: each letter's words and the company's details save themselves; the picture beside a letter follows the typing.

export async function saveMailTextsAction(kind: string, fd: FormData): Promise<ActionResult> {
  if (!isMailKind(kind)) return invalid({ _: "Tundmatu kiri." });
  return adminAction("save letter", async (db) => toResult(await saveMailTexts(db, kind, formObject(fd))), fd);
}

/** A reminder's own settings: on or off, its days, its discount. */
export async function saveReminderAction(kind: string, fd: FormData): Promise<ActionResult> {
  if (!isReminderKind(kind)) return invalid({ _: "Tundmatu kiri." });
  return adminAction("save reminder", async (db) => toResult(await saveReminderForm(db, kind, formObject(fd))), fd);
}

/** The switch in the list of letters. */
export async function switchReminderAction(kind: string, on: boolean): Promise<ActionResult> {
  if (!isReminderKind(kind) || typeof on !== "boolean") return invalid({ _: "Tundmatu kiri." });
  return adminAction("switch reminder", async (db) => {
    await switchReminder(db, kind, on);
    return { ok: true };
  });
}

export async function saveCompanyAction(fd: FormData): Promise<ActionResult> {
  return adminAction("save company", async (db) => toResult(await saveCompany(db, formObject(fd))), fd);
}

/** The letter with the words as typed, for the picture beside the form; null when it cannot be drawn. */
export async function previewMailAction(kind: string, lang: string, fd: FormData): Promise<{ subject: string; html: string } | null> {
  await requireAdmin();
  const typed = parseMailTexts(formObject(fd));
  if (!isMailKind(kind) || !isLocale(lang) || !typed.ok) return null;
  try {
    const { subject, html } = await sampleLetter(getDb(), kind, lang, typed.value);
    return { subject, html };
  } catch (e) {
    logFailure("[admin] letter preview", e);
    return null;
  }
}

/** "Saada proov mulle": the letter with the words as typed, to the signed-in admin's own address and nobody else's. */
export async function sendProofAction(kind: string, lang: string, fd: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const typed = parseMailTexts(formObject(fd));
  if (!isMailKind(kind) || !isLocale(lang) || !typed.ok) return invalid({ _: "Paranda enne punaselt märgitud väljad." });
  try {
    const db = getDb();
    if (!(await allow(db, "mailProof", admin.id))) return invalid({ _: "Liiga palju proove järjest. Proovi tunni aja pärast uuesti." });
    const [letter, settings] = await Promise.all([sampleLetter(db, kind, lang, typed.value), loadMailSettings(db)]);
    const r = await sendMail(db, { ...letter, to: admin.email, subject: `[Proov] ${letter.subject}`, replyTo: replyTo(settings) }, { share: "offer" });
    if (r.ok) return { ok: true, message: `Proov on teel: ${admin.email}` };
    const why = {
      not_configured: "Siin arvutis kirju ei saadeta: saatmine töötab ainult veebis.",
      daily_cap: "Tänane kirjade hulk on täis. Proovi homme uuesti.",
      failed: "Kirja saatmine ei õnnestunud. Proovi mõne minuti pärast uuesti.",
    };
    return invalid({ _: why[r.reason] });
  } catch (e) {
    logFailure("[admin] letter proof", e);
    return invalid({ _: "Kirja saatmine ei õnnestunud. Proovi uuesti." });
  }
}
