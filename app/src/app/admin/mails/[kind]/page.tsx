import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminForm } from "@/components/admin/admin-form";
import { I18nInput } from "@/components/admin/fields";
import { MailPreview, MailWords } from "@/components/admin/mail-tools";
import { PageHead, ui } from "@/components/admin/ui";
import { getDb } from "@/db/client";
import { isMailKind, loadMailSettings, type TextField } from "@/domain/mails";
import { isReminderKind, loadReminderSettings } from "@/domain/reminders";
import { sampleLetter } from "@/server/mails/sample";
import { previewMailAction, saveMailTextsAction, sendProofAction } from "../../_actions/mails";
import { adminPage } from "../../_lib/guard";
import { MAIL_INFO, WORD_LABEL, WORDS_AT } from "../info";
import { ReminderPanel } from "../reminder-panel";

export const metadata: Metadata = { title: "Kiri" };

/** One letter's words in three languages, with the letter beside them as it will look (canvas "E-mails", board 18). */
export default async function MailEditor({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!(await adminPage(`/admin/mails/${kind}`))) return null;
  if (!isMailKind(kind)) notFound();
  const db = getDb();
  const reminder = isReminderKind(kind) ? kind : null;
  const [{ texts }, letter, reminders] = await Promise.all([loadMailSettings(db), sampleLetter(db, kind, "et"), reminder ? loadReminderSettings(db) : null]);
  const t = texts[kind];
  const tools = (name: TextField) => {
    const words = WORDS_AT[kind][name];
    return words && <MailWords name={name} words={words.map((word) => ({ word, label: WORD_LABEL[word] }))} />;
  };

  return (
    <>
      <PageHead title={MAIL_INFO[kind].title} crumb={{ href: "/admin/mails", label: "Kirjad" }} lead={MAIL_INFO[kind].lead} />
      {reminder && reminders ? <ReminderPanel kind={reminder} settings={reminders} /> : null}
      <div className={`sg-panel ${ui.writing}`} data-editor>
        <AdminForm autosave action={saveMailTextsAction.bind(null, kind)} langSwitch>
          <div className={ui.writeSplit}>
            <div className={ui.writeFields}>
              <I18nInput
                name="subject"
                label="Kirja teema"
                defaultValue={t.subject}
                maxLength={120}
                tools={tools("subject")}
                hint="Seda näeb telefonis ka teine inimene. Hoia see neutraalne."
              />
              <I18nInput name="heading" label="Pealkiri" defaultValue={t.heading} maxLength={60} tools={tools("heading")} />
              <I18nInput name="text" label="Tekst" defaultValue={t.text} multiline rows={4} maxLength={1000} tools={tools("text")} />
              <I18nInput name="button" label="Nupp" defaultValue={t.button} maxLength={40} tools={tools("button")} />
              <p className={ui.hint}>
                {kind === "remind2" ? "Kuupäeva, hinna ja koodi paneb pood kirja ise. " : ""}Kui jätad välja tühjaks, läheb kirja jälle esialgne tekst.
              </p>
            </div>
            <MailPreview
              initial={{ subject: letter.subject, html: letter.html }}
              preview={previewMailAction.bind(null, kind)}
              proof={sendProofAction.bind(null, kind)}
            />
          </div>
        </AdminForm>
      </div>
    </>
  );
}
