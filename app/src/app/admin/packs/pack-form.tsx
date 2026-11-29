import { AdminForm } from "@/components/admin/admin-form";
import { CoverUpload } from "@/components/admin/cover-upload";
import { AccentInput, CheckInput, I18nInput, SelectInput, TextInput } from "@/components/admin/fields";
import { ui } from "@/components/admin/ui";
import type { Pack } from "@/domain/admin/packs";
import { PACK_KINDS, WORLD_OF_KIND } from "@/domain/game-kinds";
import { savePackAction } from "../_actions/packs";
import { INTENSITY_LABEL, KIND_HINT, KIND_LABEL, WORLD_LABEL } from "./labels";

const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** Every field of a pack. `pack` null: a new one (saving opens its editor). */
export function PackForm({ pack, hasContent = false }: { pack: Pack | null; hasContent?: boolean }) {
  const kinds = PACK_KINDS.map((k) => ({ value: k, label: `${KIND_LABEL[k]} (${WORLD_LABEL[WORLD_OF_KIND[k]]})` }));
  return (
    <AdminForm autosave={!!pack} action={savePackAction.bind(null, pack?.id ?? null)} langSwitch submitLabel={pack ? "Salvesta pakk" : "Loo pakk"}>
      <div className={ui.grid}>
        <TextInput saveOnBlur name="slug" label="Slug (aadress)" defaultValue={pack?.slug} required prefix="/packs/" hint="Väikesed tähed, numbrid ja sidekriipsud." />
        <SelectInput
          name="kind"
          label="Tüüp ja maailm"
          options={kinds}
          defaultValue={pack?.kind ?? "questions"}
          required
          hint={pack ? `${KIND_HINT[pack.kind]}${hasContent ? " Tüüpi saab muuta ainult siis, kui sisu sobib uude tüüpi." : ""}` : "Tüüp määrab maailma ja kaarditüübid."}
        />
        <SelectInput
          name="status"
          label="Olek"
          options={[
            { value: "draft", label: "Mustand (peidus)" },
            { value: "published", label: "Avaldatud" },
            { value: "archived", label: "Arhiivis (peidus, ostnud näevad)" },
          ]}
          defaultValue={pack?.status ?? "draft"}
        />
      </div>

      <I18nInput name="title" label="Pealkiri" defaultValue={pack?.title} required maxLength={120} />
      <I18nInput name="tagline" label="Lühikirjeldus" defaultValue={pack?.tagline} maxLength={200} hint="Üks rida kaardi all." />
      <I18nInput name="description" label="Kirjeldus" defaultValue={pack?.description} multiline rows={4} maxLength={4000} />
      <I18nInput name="usage" label="Millal mängida" defaultValue={pack?.usage} maxLength={120} placeholder="Esimene kohtumine · 20–40 min" />

      <div className={ui.grid}>
        <SelectInput
          name="intensity"
          label="Intensiivsus"
          options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: INTENSITY_LABEL[n] }))}
          defaultValue={String(pack?.intensity ?? 1)}
        />
        <TextInput name="price" label="Hind" defaultValue={pack ? euros(pack.priceCents) : "0,00"} inputMode="decimal" prefix="€" hint="0 = tasuta." />
        <TextInput
          name="previewCount"
          label="Proovikaarte"
          defaultValue={pack?.previewCount ?? 2}
          inputMode="numeric"
          hint="Mitu kaarti (või stsenaariumi) saab enne ostu proovida."
        />
        <AccentInput defaultValue={pack?.accent ?? null} />
      </div>
      <CheckInput name="featured" label="Tõsta esile (avalehel ja poes ees)" defaultChecked={pack?.featured} />
      <CoverUpload defaultValue={pack?.coverKey ?? null} />
    </AdminForm>
  );
}
