"use server";

import { getDb } from "@/db/client";
import type { ActionResult } from "@/components/admin/action-result";
import { formObject } from "@/domain/admin/form";
import { isMailKind, loadMailSettings, parseMailTexts, saveCompany, saveMailTexts } from "@/domain/mails";
import { isReminderKind, saveReminderForm, switchReminder } from "@/domain/reminders";
import { isLocale } from "@/i18n/config";
import { logFailure } from "@/server/log";
import { sampleLetter } from "@/server/mails/sample";
import { adminAction, invalid, signedOut, toResult } from "../_lib/action";
import { actionAdmin } from "../_lib/guard";
import { sendProof } from "../_lib/proof";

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
  if (!(await actionAdmin())) return null;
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
  const admin = await actionAdmin();
  if (!admin) return signedOut();
  const typed = parseMailTexts(formObject(fd));
  if (!isMailKind(kind) || !isLocale(lang) || !typed.ok) return invalid({ _: "Paranda enne punaselt märgitud väljad." });
  return sendProof(admin, async (db) => {
    const [letter, settings] = await Promise.all([sampleLetter(db, kind, lang, typed.value), loadMailSettings(db)]);
    return { letter, settings };
  });
}
