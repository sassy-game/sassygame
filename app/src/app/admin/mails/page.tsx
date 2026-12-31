import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { TextInput } from "@/components/admin/fields";
import { Icon } from "@/components/admin/icons";
import { InlineSwitch } from "@/components/admin/inline-switch";
import { RowList } from "@/components/admin/lists";
import { BarAction } from "@/components/admin/shell";
import { Badge, Empty, PageHead, ui } from "@/components/admin/ui";
import { getDb } from "@/db/client";
import { deleteUntouchedCampaigns, listCampaigns } from "@/domain/campaigns";
import { isReminderKind, loadReminderSettings } from "@/domain/reminders";
import { COMPANY_SAMPLE, loadMailSettings, MAIL_KINDS, offerReaders, sentCounts } from "@/domain/mails";
import { mailBudget, mailsToday } from "@/server/mail";
import { createCampaignAction } from "../_actions/campaigns";
import { saveCompanyAction, switchReminderAction } from "../_actions/mails";
import { adminPage } from "../_lib/guard";
import { CAMPAIGN_STATE, campaignLines, campaignTitle, MAIL_INFO, reminderWhen } from "./info";

export const metadata: Metadata = { title: "Kirjad" };

/** Kirjad (canvas "E-mails", 23.12): the letters the shop sends by itself, the owner's own, and whose name is under them. */
export default async function MailsPage() {
  if (!(await adminPage("/admin/mails"))) return null;
  const db = getDb();
  // drafts opened by "+ Uus kiri" and never touched go away after an hour
  await deleteUntouchedCampaigns(db);
  const [{ company }, counts, readers, today, reminders, own] = await Promise.all([
    loadMailSettings(db),
    sentCounts(db),
    offerReaders(db),
    mailsToday(db),
    loadReminderSettings(db),
    listCampaigns(db),
  ]);
  const now = new Date();
  const { cap, reserve } = mailBudget();

  return (
    <>
      <PageHead title="Kirjad" lead="Kirjad, mida pood saadab sinu ostjatele. Vajuta kirjale, et selle teksti muuta.">
        <span className={ui.wideOnly}>
          <ActionButton action={createCampaignAction} variant="primary">
            + Uus kiri
          </ActionButton>
        </span>
        <BarAction>
          <ActionButton action={createCampaignAction} variant="bar" title="Uus kiri">
            <Icon name="plus" size={22} />
          </ActionButton>
        </BarAction>
      </PageHead>

      <p className={`${ui.hint} ${ui.phoneOnly}`}>
        Täna saadetud {today} / {cap}. Pakkumisi soovib {readers.total} {readers.total === 1 ? "inimene" : "inimest"}.
      </p>
      <div className={`${ui.stats} ${ui.wideOnly}`}>
        <div className={ui.stat}>
          <span>Soovib pakkumisi</span>
          <strong>
            {readers.total} {readers.total === 1 ? "inimene" : "inimest"}
          </strong>
          <small>
            eesti {readers.by.et}, vene {readers.by.ru}, inglise {readers.by.en}
          </small>
        </div>
        <div className={ui.stat}>
          <span>Täna saadetud</span>
          <strong>
            {today} / {cap}
          </strong>
          <small>Koodidele ja ostudele hoiame {reserve} kirja alles</small>
        </div>
        <div className={ui.stat}>
          <span>Vastused tulevad</span>
          <strong>{company.email ? "sinu postkasti" : "veel ei kuhugi"}</strong>
          <small>{company.email || "Lisa all e-post, kuhu ostja saab vastata"}</small>
        </div>
      </div>

      <section className={ui.section} aria-labelledby="mails-auto">
        <h2 id="mails-auto">Pood saadab ise</h2>
        <RowList
          cols="minmax(0, 1.2fr) minmax(0, 1.4fr) minmax(0, 0.9fr) 64px 100px 24px"
          colsMid="minmax(0, 1.2fr) minmax(0, 1.4fr) 64px 100px 24px"
          head={
            <>
              <span>Kiri</span>
              <span>Millal</span>
              <span data-wide>Kellele</span>
              <span>Sees</span>
              <span className={ui.num}>30 päevaga</span>
              <span />
            </>
          }
        >
          {MAIL_KINDS.map((kind) => {
            const m = MAIL_INFO[kind];
            const reminder = isReminderKind(kind) ? kind : null;
            const when = reminder ? reminderWhen(reminders)[reminder] : m.when;
            // the second one follows the first: with that one off it never goes
            const waits = kind === "remind2" && reminders.remind2.on && !reminders.remind1.on;
            return (
              <div key={kind} className={ui.rowItem}>
                <div className={ui.rowLine}>
                  <span data-main>
                    <Link href={`/admin/mails/${kind}`} className={ui.rowLink}>
                      {m.title}
                    </Link>
                    <span className={`${ui.rowSub} ${ui.phoneOnly}`}>{when}</span>
                    {waits ? <span className={ui.rowSub}>Ei lähe, kuni esimene meeldetuletus on väljas</span> : null}
                  </span>
                  <span>{when}</span>
                  <span data-wide>{m.who}</span>
                  {reminder ? (
                    <span data-tag>
                      <InlineSwitch checked={reminders[reminder].on} label={`${m.title}: saada seda kirja`} action={switchReminderAction.bind(null, reminder)} />
                    </span>
                  ) : (
                    <span className={ui.faint}>alati</span>
                  )}
                  <span className={ui.num}>{counts.get(kind) ?? 0}</span>
                  <span data-tag={reminder ? undefined : ""} className={ui.rowChevron} aria-hidden="true">
                    <Icon name="right" size={18} />
                  </span>
                </div>
              </div>
            );
          })}
        </RowList>
      </section>

      <section className={ui.section} aria-labelledby="mails-own">
        <h2 id="mails-own">Sinu kirjutatud</h2>
        {own.length ? (
          <RowList
            cols="minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr) 24px"
            head={
              <>
                <span>Kiri</span>
                <span>Olek</span>
                <span>Kellele läks</span>
                <span />
              </>
            }
          >
            {own.map((c) => {
              const [tone, label] = CAMPAIGN_STATE[c.status];
              const { when, how } = campaignLines(c, now);
              return (
                <div key={c.id} className={ui.rowItem}>
                  <div className={ui.rowLine}>
                    <span data-main>
                      <Link href={`/admin/mails/own/${c.id}`} className={ui.rowLink}>
                        {campaignTitle(c)}
                      </Link>
                      <span className={`${ui.rowSub} ${ui.wideOnly}`}>{when}</span>
                      <span className={`${ui.rowSub} ${ui.phoneOnly}`}>{how || when}</span>
                    </span>
                    <span data-tag>
                      <Badge tone={tone}>{label}</Badge>
                    </span>
                    <span>{how}</span>
                    <span className={ui.rowChevron} aria-hidden="true">
                      <Icon name="right" size={18} />
                    </span>
                  </div>
                </div>
              );
            })}
          </RowList>
        ) : (
          <Empty>Siia tulevad kirjad, mille kirjutad ise: uus mäng, soodustus, tervitus. Need lähevad kõigile, kes on pakkumisi soovinud. Alusta nupust „+ Uus kiri“.</Empty>
        )}
      </section>

      <section className={ui.section} aria-labelledby="mails-company">
        <h2 id="mails-company">Sinu ettevõte</h2>
        <p className={ui.hint}>Need read seisavad iga kirja all. Kuni nimi on tühi, on kirjas näidis: {COMPANY_SAMPLE.name}.</p>
        <AdminForm autosave action={saveCompanyAction}>
          <TextInput name="name" label="Ettevõtte nimi" defaultValue={company.sample ? "" : company.name} maxLength={120} />
          <TextInput name="regCode" label="Registrikood" inputMode="numeric" defaultValue={company.sample ? "" : company.regCode} maxLength={40} />
          <TextInput
            saveOnBlur
            name="email"
            type="email"
            inputMode="email"
            label="E-post küsimuste jaoks"
            defaultValue={company.email}
            maxLength={254}
            hint="Siia tuleb ostja vastus, kui ta vajutab kirjas „Vasta“. Aadressi näevad kõik, kes kirja saavad."
          />
        </AdminForm>
      </section>
    </>
  );
}
