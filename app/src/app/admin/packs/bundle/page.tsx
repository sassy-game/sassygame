import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { CheckInput, I18nInput, MultiCheck, TextInput } from "@/components/admin/fields";
import { euro, PageHead, ui } from "@/components/admin/ui";
import { getDb } from "@/db/client";
import { bundleOffer, separateRange } from "@/domain/bundle";
import { getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { saveBundleAction } from "../../_actions/bundle";
import { adminPage } from "../../_lib/guard";

export const metadata: Metadata = { title: "Kolm maailma" };

const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/**
 * Pakid, Kolm maailma (canvas page b5, the owner's answer of 21.12): the offer where a buyer picks one pack from each world
 * and pays one price for the three. On or off, the price, its title, slogan and text, and which paid packs can be picked. Two
 * forms, each saves itself; the price only when the field is left, since every save is the next buyer's price.
 */
export default async function BundleAdminPage() {
  if (!(await adminPage("/admin/packs/bundle"))) return null;
  const db = getDb();
  // every paid pack in the store, as the owner sees it (no one is signed in here as a buyer)
  const offer = await bundleOffer(db, null);
  const conf = offer.settings;
  const out = new Set(conf.excluded);
  const withAll = await bundleOffer(db, null, { ...conf, excluded: [] });
  const range = separateRange(offer);
  const worlds = getDict("et").common.worlds;

  return (
    <>
      <PageHead
        title="Kolm maailma"
        crumb={{ href: "/admin/packs", label: "Pakid" }}
        lead="Pakkumine, kus ostja valib igast maailmast ühe paki ja maksab kolme eest ühe hinna. Kõik muudatused salvestuvad ise."
      />

      <section className={ui.section} aria-label="Pakkumine">
        <AdminForm autosave action={saveBundleAction.bind(null, "settings")} langSwitch>
          <CheckInput
            name="enabled"
            label="Näita poes"
            defaultChecked={conf.enabled}
            hint="Väljas olles pakkumist poes ega pakkide lehtedel pole. Kui ühest maailmast pole ostjal enam midagi valida, ei näe ta seda niikuinii."
          />
          <TextInput
            saveOnBlur
            name="priceCents"
            label="Hind kolme eest"
            prefix="€"
            inputMode="decimal"
            defaultValue={euros(conf.priceCents)}
            hint={
              range
                ? `Kolm pakki maksavad eraldi praegu ${euro(range.min)} kuni ${euro(range.max)}. Kui valitud kolm on kokku odavamad, maksab ostja väiksema summa. Salvestub, kui lahkud väljalt.`
                : "Kui valitud kolm on kokku odavamad, maksab ostja väiksema summa. Salvestub, kui lahkud väljalt."
            }
          />
          <I18nInput name="title" label="Pealkiri" defaultValue={conf.title} required maxLength={80} />
          <I18nInput
            name="slogan"
            label="Loosung poe kaardil"
            defaultValue={conf.slogan}
            maxLength={60}
            hint="Suur rida poe punasel kaardil. Kui see on tühi, on seal pealkiri."
          />
          <I18nInput name="text" label="Lühike tekst poes" defaultValue={conf.text} multiline rows={2} maxLength={300} hint="Pealkirja all poe pakkumises." />
        </AdminForm>
      </section>

      <section className={ui.section} aria-labelledby="bundle-packs">
        <h2 id="bundle-packs">Mis on valikus</h2>
        <p className={ui.hint}>
          Tasulised pakid, mis on poes nähtaval. Võta linnuke ära, kui pakki ei tohi komplekti valida. Tasuta pakid on niigi tasuta.
          Pakki ennast muudad <Link href="/admin/packs">Pakkide</Link> all.
        </p>
        <AdminForm autosave action={saveBundleAction.bind(null, "packs")}>
          {withAll.worlds.map((w) => (
            <MultiCheck
              key={w.world}
              name="included"
              label={worlds[w.world].title}
              options={w.options.map(({ pack }) => ({ value: pack.id, label: `${pick(pack.title, "et") || "Nimetu pakk"} · eraldi ${euro(pack.priceCents)}` }))}
              defaultValues={w.options.filter(({ pack }) => !out.has(pack.id)).map(({ pack }) => pack.id)}
              hint={w.options.length === 0 ? "Siin pole praegu ühtki tasulist pakki: pakkumist poes ei näidata." : undefined}
            />
          ))}
        </AdminForm>
      </section>
    </>
  );
}
