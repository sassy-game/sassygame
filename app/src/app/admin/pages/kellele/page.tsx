import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { I18nInput, SelectInput } from "@/components/admin/fields";
import { PageHead, ui } from "@/components/admin/ui";
import { getDb } from "@/db/client";
import { listPublishedPacks } from "@/domain/packs";
import { loadWhoFor, startPack, WHO_KEYS } from "@/domain/who-for";
import { pick } from "@/i18n/field";
import { saveWhoForAction } from "../../_actions/who-for";
import { adminPage } from "../../_lib/guard";

export const metadata: Metadata = { title: "Kellele mäng sobib?" };

const ORDER = ["Esimene nimi", "Teine nimi", "Kolmas nimi", "Neljas nimi"];

/**
 * Lehed, Kellele mäng sobib? (canvas page b7, Maria's pick of 23.12): the title of this part of Home, and for each of the
 * four the name, the text and the pack its link opens. One form that saves itself; the photos are in Pildid.
 */
export default async function WhoForAdminPage() {
  if (!(await adminPage("/admin/pages/kellele"))) return null;
  const db = getDb();
  const [conf, packs] = await Promise.all([loadWhoFor(db), listPublishedPacks(db)]);
  const options = packs.map((p) => ({ value: p.id, label: pick(p.title, "et") || "Nimetu pakk" }));

  return (
    <>
      <PageHead
        title="Kellele mäng sobib?"
        crumb={{ href: "/admin/pages", label: "Lehed" }}
        lead="Neli nime avalehel: külastaja vajutab nimele ja näeb fotot, teksti ja pakki, millest alustada. Kõik muudatused salvestuvad ise."
      />
      <p className={ui.hint}>
        Fotod vahetad <Link href="/admin/photos">Piltide</Link> all.
      </p>
      <section className={ui.section} aria-label="Nimed ja tekstid">
        <AdminForm autosave action={saveWhoForAction} langSwitch>
          <I18nInput name="title" label="Pealkiri" defaultValue={conf.title} required maxLength={60} />
          {WHO_KEYS.map((key, i) => {
            const { packId, name, text } = conf[key];
            // a chosen pack that is not in the store now stays chosen, so a save here does not forget it
            const hidden = packId && !packs.some((p) => p.id === packId) ? [{ value: packId, label: "Valitud pakk pole praegu poes, linki ei näidata" }] : [];
            return (
              <fieldset key={key} className={ui.fieldset}>
                <legend>{ORDER[i]}</legend>
                <I18nInput name={`${key}.name`} label="Nimi" defaultValue={name} required maxLength={24} hint="Üks või kaks sõna. Lehel on see suurte tähtedega." />
                <I18nInput name={`${key}.text`} label="Tekst" defaultValue={text} required multiline rows={2} maxLength={200} hint="Üks või kaks lauset. Nähtav, kui nimi on lahti." />
                <SelectInput
                  name={`${key}.packId`}
                  label="Pakk, millest alustada"
                  defaultValue={hidden[0]?.value ?? startPack(conf, key, packs)?.id ?? ""}
                  options={[{ value: "", label: "Ilma lingita" }, ...hidden, ...options]}
                  hint="Teksti all on link „Alusta siit“ selle paki lehele."
                />
              </fieldset>
            );
          })}
        </AdminForm>
      </section>
    </>
  );
}
