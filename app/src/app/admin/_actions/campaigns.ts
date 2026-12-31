"use server";

import { after } from "next/server";
import type { ActionResult } from "@/components/admin/action-result";
import { getDb } from "@/db/client";
import { formObject } from "@/domain/admin/form";
import { copyCampaign, createCampaign, deleteCampaign, parseCampaign, saveCampaign, stopCampaign } from "@/domain/campaigns";
import { loadMailSettings } from "@/domain/mails";
import { isLocale } from "@/i18n/config";
import { logFailure } from "@/server/log";
import { campaignChecks, campaignSample, sendCampaigns, startCampaign, type CampaignChecks } from "@/server/mails/campaign";
import { adminAction, idOf, invalid, signedOut, toResult } from "../_lib/action";
import { actionAdmin } from "../_lib/guard";
import { sendProof } from "../_lib/proof";

// The owner's own letters (Kirjad, "Sinu kirjutatud"). A draft saves itself; sending is the one step that cannot be taken
// back, so it is a button of its own with a question, and is checked again on the server.

const where = (id: string) => `/admin/mails/own/${id}`;

/** "+ Uus kiri": a draft to fill in, and its editor opens. */
export async function createCampaignAction(): Promise<ActionResult> {
  return adminAction("create campaign", async (db) => ({ ok: true, redirectTo: where((await createCampaign(db)).id) }));
}

export async function saveCampaignAction(id: string, fd: FormData): Promise<ActionResult> {
  return adminAction("save campaign", async (db) => toResult(await saveCampaign(db, idOf(id), formObject(fd))), fd);
}

export async function copyCampaignAction(id: string): Promise<ActionResult> {
  return adminAction("copy campaign", async (db) => {
    const copy = await copyCampaign(db, idOf(id));
    return copy ? { ok: true, redirectTo: where(copy.id) } : invalid({ _: "Kirja ei leitud." });
  });
}

export async function deleteCampaignAction(id: string): Promise<ActionResult> {
  return adminAction("delete campaign", async (db) =>
    (await deleteCampaign(db, idOf(id))) ? { ok: true, redirectTo: "/admin/mails" } : invalid({ _: "Saadetud kirja kustutada ei saa." }),
  );
}

/** The letter as typed, for the picture beside the form; null when it cannot be drawn. */
export async function previewCampaignAction(lang: string, fd: FormData): Promise<{ subject: string; html: string } | null> {
  if (!(await actionAdmin())) return null;
  const typed = parseCampaign(formObject(fd));
  if (!isLocale(lang) || !typed.ok) return null;
  try {
    const { subject, html } = await campaignSample(getDb(), typed.value, lang);
    return { subject, html };
  } catch (e) {
    logFailure("[admin] campaign preview", e);
    return null;
  }
}

/** "Saada proov mulle": the letter as typed, to the signed-in admin's own address and nobody else's. */
export async function proofCampaignAction(lang: string, fd: FormData): Promise<ActionResult> {
  const admin = await actionAdmin();
  if (!admin) return signedOut();
  const typed = parseCampaign(formObject(fd));
  if (!isLocale(lang) || !typed.ok) return invalid({ _: "Paranda enne punaselt märgitud väljad." });
  return sendProof(admin, async (db) => {
    const [letter, settings] = await Promise.all([campaignSample(db, typed.value, lang), loadMailSettings(db)]);
    return { letter, settings };
  });
}

/** "Saada kõigile…": saves the letter as it is on the screen, and says who would get it and when. */
export async function checkCampaignAction(id: string, fd: FormData): Promise<ActionResult & { checks?: CampaignChecks }> {
  if (!(await actionAdmin())) return signedOut();
  const input = formObject(fd);
  const typed = parseCampaign(input);
  if (!typed.ok) return invalid({ _: "Paranda enne punaselt märgitud väljad." });
  try {
    const db = getDb();
    const saved = await saveCampaign(db, idOf(id), input);
    if (!saved.ok) return toResult(saved);
    return { ok: true, checks: await campaignChecks(db, typed.value) };
  } catch (e) {
    logFailure("[admin] campaign checks", e);
    return invalid({ _: "Ei õnnestunud. Proovi uuesti." });
  }
}

/** The dialog's button. The first letters go right after the answer; the rest with the next mornings' runs. */
export async function startCampaignAction(id: string): Promise<ActionResult> {
  return adminAction("send campaign", async (db) => {
    const r = await startCampaign(db, idOf(id));
    if (r.ok) after(() => sendCampaigns(getDb()).catch((e) => logFailure("[admin] campaign sending", e)));
    return toResult(r, "Kiri on teel.");
  });
}

export async function stopCampaignAction(id: string): Promise<ActionResult> {
  return adminAction("stop campaign", async (db) => ((await stopCampaign(db, idOf(id))) ? { ok: true } : invalid({ _: "See kiri ei ole enam saatmisel." })));
}
