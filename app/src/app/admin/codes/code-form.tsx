import { AdminForm } from "@/components/admin/admin-form";
import { CheckInput, SelectInput, TextArea, TextInput } from "@/components/admin/fields";
import { ui } from "@/components/admin/ui";
import type { DiscountCode } from "@/domain/admin/codes";
import { tallinnDateString } from "@/domain/admin/form";
import { saveCodeAction } from "../_actions/sales";

const euros = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2).replace(".", ","));

export function CodeForm({ code, creators }: { code: DiscountCode | null; creators: { id: string; name: string; active: boolean }[] }) {
  return (
    <AdminForm autosave={!!code} action={saveCodeAction.bind(null, code?.id ?? null)} submitLabel={code ? "Salvesta kood" : "Loo kood"}>
      <div className={ui.grid}>
        <TextInput saveOnBlur name="code" label="Kood" defaultValue={code?.code} required maxLength={32} hint="Salvestatakse suurtähtedega, nt MARIA10." />
        <TextInput name="percentOff" label="Allahindlus %" defaultValue={code?.percentOff} inputMode="numeric" hint="1–100. Täida see või summa." />
        <TextInput name="amountOff" label="Allahindlus €" defaultValue={euros(code?.amountOffCents ?? null)} inputMode="decimal" prefix="€" hint="Täida see või protsent, mitte mõlemad." />
        <SelectInput
          name="creatorId"
          label="Looja"
          options={[{ value: "", label: "– pole –" }, ...creators.map((c) => ({ value: c.id, label: `${c.name}${c.active ? "" : " (mitteaktiivne)"}` }))]}
          defaultValue={code?.creatorId ?? ""}
          hint="Koodiga ostud lähevad selle looja arvele."
        />
        <TextInput name="startsAt" type="date" label="Kehtib alates" defaultValue={tallinnDateString(code?.startsAt)} hint="Tühi: kohe." />
        <TextInput name="endsAt" type="date" label="Kehtib kuni (kaasa arvatud)" defaultValue={tallinnDateString(code?.endsAt)} hint="Tühi: tähtajatu." />
        <TextInput name="maxUses" label="Kasutusi kokku" defaultValue={code?.maxUses} inputMode="numeric" hint="Tühi: piiramatu. Loetakse makstud tellimusi." />
      </div>
      <CheckInput name="active" label="Aktiivne" defaultChecked={code?.active ?? true} />
      <TextArea name="note" label="Märkus (ainult haldusele)" defaultValue={code?.note} rows={2} />
    </AdminForm>
  );
}
