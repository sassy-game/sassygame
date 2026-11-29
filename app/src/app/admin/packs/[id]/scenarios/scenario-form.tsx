import { AdminForm } from "@/components/admin/admin-form";
import { CoverUpload } from "@/components/admin/cover-upload";
import { I18nInput, TextInput } from "@/components/admin/fields";
import { StepsEditor } from "@/components/admin/steps-editor";
import { ui } from "@/components/admin/ui";
import { SCENARIO_DRAFT_PREFIX, type Scenario } from "@/domain/admin/scenarios";
import { saveScenarioPartAction } from "../../../_actions/packs";

// The scenario editor's three forms (docs/design/admin.md 6.5): the texts and steps in the middle, the timer and cover
// in the inspector, the address. Each saves itself and only its own fields. Publishing belongs to the pack.

/** Pealkiri, Lühikirjeldus, Sissejuhatus, Mida on vaja, Reeglid, Sammud. */
export function ScenarioTexts({ packId, scenario }: { packId: string; scenario: Scenario }) {
  return (
    <AdminForm autosave action={saveScenarioPartAction.bind(null, packId, scenario.id, "texts")} langSwitch>
      <I18nInput name="title" label="Pealkiri" defaultValue={scenario.title} required maxLength={120} autoFocus={!scenario.title.et} />
      <I18nInput name="tagline" label="Lühikirjeldus" defaultValue={scenario.tagline} maxLength={200} />
      <I18nInput name="intro" label="Sissejuhatus" defaultValue={scenario.intro} multiline rows={4} hint="Lugu, mis paneb proovima." />
      <I18nInput name="setup" label="Mida on vaja" defaultValue={scenario.setup} multiline rows={3} hint="Asjad, koht, meeleolu." />
      <I18nInput name="rules" label="Reeglid" defaultValue={scenario.rules} multiline rows={4} hint="Üks reegel rea kohta." />
      <StepsEditor defaultValue={scenario.steps} />
    </AdminForm>
  );
}

/** The inspector: the timer and the cover. */
export function ScenarioSettings({ packId, scenario }: { packId: string; scenario: Scenario }) {
  return (
    <AdminForm autosave action={saveScenarioPartAction.bind(null, packId, scenario.id, "settings")}>
      <div className={ui.pair}>
        <TextInput name="timerMin" label="Vähemalt (min)" defaultValue={scenario.timerMinMinutes} inputMode="numeric" />
        <TextInput name="timerMax" label="Kõige rohkem (min)" defaultValue={scenario.timerMaxMinutes} inputMode="numeric" />
      </div>
      <p className={ui.hint}>Mõlemad tühjad: taimerit pole.</p>
      <CoverUpload defaultValue={scenario.coverKey} wide />
    </AdminForm>
  );
}

/** The address inside the pack: follows the Estonian title until edited by hand. */
export function ScenarioAddress({ packId, packSlug, scenario }: { packId: string; packSlug: string; scenario: Scenario }) {
  return (
    // keyed by the address: when the title moves it, the field shows the new one after the page refreshes
    <AdminForm key={scenario.slug} autosave action={saveScenarioPartAction.bind(null, packId, scenario.id, "address")}>
      <TextInput
        saveOnBlur
        name="slug"
        label="Aadress"
        defaultValue={scenario.slug}
        prefix={`/play/${packSlug}/`}
        hint={scenario.slug.startsWith(SCENARIO_DRAFT_PREFIX) ? "Tekib pealkirjast." : "Tuleb pealkirjast, kuni muudad seda käsitsi. Unikaalne selle paki sees."}
      />
    </AdminForm>
  );
}
