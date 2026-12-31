import { AdminForm } from "@/components/admin/admin-form";
import { CheckInput, SelectInput, TextArea, TextInput } from "@/components/admin/fields";
import { ui } from "@/components/admin/ui";
import type { DiscountCode } from "@/domain/admin/codes";
import { tallinnDateString } from "@/domain/admin/form";
import { saveCodeAction } from "../_actions/sales";
import { DiscountInput } from "./discount-input";

// A code's fields, opened in its row in the list. Saves itself; the code's text only when its field is left (it changes
// what people type at checkout).

export function CodeForm({ code, creators }: { code: DiscountCode; creators: { id: string; name: string; active: boolean }[] }) {
  return (
    <AdminForm autosave action={saveCodeAction.bind(null, code.id)}>
      <div className={ui.grid}>
        <TextInput saveOnBlur name="code" label="Kood" defaultValue={code.code} required maxLength={32} hint="Suurtähtedega, nt MARIA10." />
        <DiscountInput percentOff={code.percentOff} amountOffCents={code.amountOffCents} />
        <SelectInput
          name="creatorId"
          label="Looja"
          options={[{ value: "", label: "– pole –" }, ...creators.map((c) => ({ value: c.id, label: `${c.name}${c.active ? "" : " (mitteaktiivne)"}` }))]}
          defaultValue={code.creatorId ?? ""}
          hint="Koodiga ostud lähevad selle looja arvele."
        />
        <TextInput name="startsAt" type="date" label="Kehtib alates" defaultValue={tallinnDateString(code.startsAt)} hint="Tühi: kohe." />
        <TextInput name="endsAt" type="date" label="Kehtib kuni (kaasa arvatud)" defaultValue={tallinnDateString(code.endsAt)} hint="Tühi: tähtajatu." />
        <TextInput saveOnBlur name="maxUses" label="Kasutusi kokku" defaultValue={code.maxUses} inputMode="numeric" hint="Tühi: piiramatu. Loetakse makstud tellimusi." />
      </div>
      <CheckInput name="active" label="Aktiivne (kood töötab kassas)" defaultChecked={code.active} />
      <TextArea name="note" label="Märkus (ainult haldusele)" defaultValue={code.note} rows={2} />
    </AdminForm>
  );
}
