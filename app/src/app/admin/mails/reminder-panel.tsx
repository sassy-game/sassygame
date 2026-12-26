import { MailSettingsForm } from "@/components/admin/mail-settings-form";
import { StepperRow, SwitchRow } from "@/components/admin/set-rows";
import { ui } from "@/components/admin/ui";
import { REMINDER_LIMITS, type ReminderKind, type ReminderSettings } from "@/domain/reminders";
import { saveReminderAction } from "../_actions/mails";

const DAYS = ["päev", "päeva"] as const;

/** Whether a reminder goes, when, and with what discount (canvas "E-mails", board 17). Saves itself. */
export function ReminderPanel({ kind, settings }: { kind: ReminderKind; settings: ReminderSettings }) {
  const second = settings.remind2;
  const waits = kind === "remind2" && !settings.remind1.on;
  return (
    <section className={`sg-panel ${ui.settings}`} aria-label="Millal see kiri läheb">
      <MailSettingsForm action={saveReminderAction.bind(null, kind)}>
        <SwitchRow
          name="on"
          label="Saada seda kirja"
          defaultChecked={settings[kind].on}
          on={waits ? "Esimene meeldetuletus on väljas, seepärast ei lähe ka see" : "Praegu sees, läheb ise"}
          off="Praegu väljas, keegi seda ei saa"
        />
        <StepperRow
          name="days"
          label="Millal saadame"
          hint={kind === "remind1" ? "Pärast pooleli jäänud ostu, õhtul" : "Pärast esimest meeldetuletust, õhtul"}
          defaultValue={settings[kind].days}
          {...REMINDER_LIMITS.days}
          unit={DAYS}
        />
        {kind === "remind2" ? (
          <>
            <StepperRow name="percent" label="Soodustus" hint="Ainult sellele pakile, mis pooleli jäi" defaultValue={second.percent} {...REMINDER_LIMITS.percent} unit="%" />
            <StepperRow name="validDays" label="Kood kehtib" hint="Siis lõpeb ise ära" defaultValue={second.validDays} {...REMINDER_LIMITS.validDays} unit={DAYS} />
          </>
        ) : null}
      </MailSettingsForm>
    </section>
  );
}
