import { AdminForm } from "@/components/admin/admin-form";
import { CoverUpload } from "@/components/admin/cover-upload";
import { I18nInput, TextInput } from "@/components/admin/fields";
import { StepsEditor } from "@/components/admin/steps-editor";
import { ui } from "@/components/admin/ui";
import type { Scenario } from "@/domain/admin/scenarios";
import { saveScenarioAction } from "../../../_actions/packs";

export function ScenarioForm({ packId, scenario }: { packId: string; scenario: Scenario | null }) {
  return (
    <AdminForm autosave={!!scenario} action={saveScenarioAction.bind(null, packId, scenario?.id ?? null)} langSwitch submitLabel={scenario ? "Salvesta stsenaarium" : "Loo stsenaarium"}>
      <div className={ui.grid}>
        <TextInput saveOnBlur name="slug" label="Slug (aadress)" defaultValue={scenario?.slug} required hint="Unikaalne selle paki sees." />
        <TextInput name="timerMin" label="Taimer: vähemalt (min)" defaultValue={scenario?.timerMinMinutes} inputMode="numeric" hint="Tühi = taimerit pole." />
        <TextInput name="timerMax" label="Taimer: kõige rohkem (min)" defaultValue={scenario?.timerMaxMinutes} inputMode="numeric" hint="Mõlemad tühjad või 1 ≤ min ≤ max." />
      </div>
      <I18nInput name="title" label="Pealkiri" defaultValue={scenario?.title} required maxLength={120} />
      <I18nInput name="tagline" label="Lühikirjeldus" defaultValue={scenario?.tagline} maxLength={200} />
      <I18nInput name="intro" label="Sissejuhatus" defaultValue={scenario?.intro} multiline rows={4} hint="Lugu, mis paneb proovima." />
      <I18nInput name="setup" label="Mida on vaja" defaultValue={scenario?.setup} multiline rows={3} hint="Asjad, koht, meeleolu." />
      <I18nInput name="rules" label="Reeglid" defaultValue={scenario?.rules} multiline rows={4} hint="Üks reegel rea kohta." />
      <StepsEditor defaultValue={scenario?.steps ?? []} />
      <CoverUpload defaultValue={scenario?.coverKey ?? null} />
    </AdminForm>
  );
}
