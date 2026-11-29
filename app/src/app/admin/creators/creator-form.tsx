import { AdminForm } from "@/components/admin/admin-form";
import { CheckInput, LockedField, TextArea, TextInput } from "@/components/admin/fields";
import { ui } from "@/components/admin/ui";
import type { Creator } from "@/domain/admin/creators";
import { saveCreatorAction } from "../_actions/sales";

// A creator's fields, opened in its row in the list (docs/design/admin.md 6.9). Saves itself; the link's address only when
// its field is left, and once an order has come through the link it is locked behind a question (old links would stop).

export function CreatorForm({ creator, used }: { creator: Creator; used: boolean }) {
  return (
    <AdminForm autosave action={saveCreatorAction.bind(null, creator.id)}>
      <div className={ui.grid}>
        <TextInput name="name" label="Nimi" defaultValue={creator.name} required maxLength={80} />
        <TextInput name="commissionPercent" label="Vahendustasu %" defaultValue={creator.commissionPercent} inputMode="numeric" required hint="0–100, makstud müügist." />
        <TextInput name="email" type="email" label="E-post" defaultValue={creator.email} hint="Väljamaksete jaoks; ei ole sisselogimiseks." />
        {used ? (
          <LockedField
            name="slug"
            label="Aadress"
            prefix="/r/"
            defaultValue={creator.slug}
            unlockLabel="Muuda"
            question="Muuta looja aadressi?"
            questionBody="Selle lingi kaudu on juba ostetud. Vana link lakkab töötamast: jagatud postitused viivad tühjale lehele."
          />
        ) : (
          <TextInput saveOnBlur name="slug" label="Aadress" defaultValue={creator.slug} required prefix="/r/" hint="Muutmisel lakkab vana link töötamast." />
        )}
      </div>
      <CheckInput name="active" label="Aktiivne (link töötab)" defaultChecked={creator.active} />
      <TextArea name="note" label="Märkus (ainult haldusele)" defaultValue={creator.note} rows={2} />
    </AdminForm>
  );
}
