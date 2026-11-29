import { AdminForm } from "@/components/admin/admin-form";
import { CheckInput, TextArea, TextInput } from "@/components/admin/fields";
import { ui } from "@/components/admin/ui";
import type { Creator } from "@/domain/admin/creators";
import { saveCreatorAction } from "../_actions/sales";

export function CreatorForm({ creator }: { creator: Creator | null }) {
  return (
    <AdminForm autosave={!!creator} action={saveCreatorAction.bind(null, creator?.id ?? null)} submitLabel={creator ? "Salvesta looja" : "Lisa looja"}>
      <div className={ui.grid}>
        <TextInput name="name" label="Nimi" defaultValue={creator?.name} required maxLength={80} />
        <TextInput saveOnBlur name="slug" label="Slug (lingis)" defaultValue={creator?.slug} required prefix="/r/" hint="Muutmisel lakkab vana link töötamast." />
        <TextInput name="email" type="email" label="E-post" defaultValue={creator?.email} hint="Väljamaksete jaoks; ei ole sisselogimiseks." />
        <TextInput name="commissionPercent" label="Vahendustasu %" defaultValue={creator?.commissionPercent ?? 10} inputMode="numeric" required hint="0–100, makstud müügist." />
      </div>
      <CheckInput name="active" label="Aktiivne (link töötab)" defaultChecked={creator?.active ?? true} />
      <TextArea name="note" label="Märkus (ainult haldusele)" defaultValue={creator?.note} rows={2} />
    </AdminForm>
  );
}
