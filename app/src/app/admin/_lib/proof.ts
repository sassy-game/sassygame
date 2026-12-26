import type { ActionResult } from "@/components/admin/action-result";
import { getDb, type Db } from "@/db/client";
import type { MailSettings } from "@/domain/mails";
import { logFailure } from "@/server/log";
import { sendMail } from "@/server/mail";
import type { Letter } from "@/server/mails/layout";
import { replyTo } from "@/server/mails/letters";
import { allow } from "@/server/ratelimit";
import type { CurrentUser } from "@/server/session";
import { invalid } from "./action";

const WHY = {
  not_configured: "Siin arvutis kirju ei saadeta: saatmine töötab ainult veebis.",
  daily_cap: "Tänane kirjade hulk on täis. Proovi homme uuesti.",
  failed: "Kirja saatmine ei õnnestunud. Proovi mõne minuti pärast uuesti.",
};

/** Sends a letter being written to the signed-in admin's own address, marked as a try. */
export async function sendProof(admin: CurrentUser, make: (db: Db) => Promise<{ letter: Letter; settings: MailSettings }>): Promise<ActionResult> {
  try {
    const db = getDb();
    if (!(await allow(db, "mailProof", admin.id))) return invalid({ _: "Liiga palju proove järjest. Proovi tunni aja pärast uuesti." });
    const { letter, settings } = await make(db);
    const r = await sendMail(db, { ...letter, to: admin.email, subject: `[Proov] ${letter.subject}`.trim(), replyTo: replyTo(settings) }, { share: "offer" });
    return r.ok ? { ok: true, message: `Proov on teel: ${admin.email}` } : invalid({ _: WHY[r.reason] });
  } catch (e) {
    logFailure("[admin] letter proof", e);
    return invalid({ _: "Kirja saatmine ei õnnestunud. Proovi uuesti." });
  }
}
