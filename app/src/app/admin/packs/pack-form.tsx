import type { ReactNode } from "react";
import { AdminForm } from "@/components/admin/admin-form";
import { CoverUpload } from "@/components/admin/cover-upload";
import { AccentInput, CheckInput, I18nInput, LockedField, ScaleInput, SelectInput, TextInput } from "@/components/admin/fields";
import { ui } from "@/components/admin/ui";
import type { Pack } from "@/domain/admin/packs";
import { packPhoto } from "@/components/photo/photos";
import { PACK_KINDS, WORLD_OF_KIND } from "@/domain/game-kinds";
import { getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { savePackPartAction } from "../_actions/packs";
import { INTENSITY_LABEL, KIND_HINT, KIND_LABEL, WORLD_LABEL } from "./labels";

// The pack editor's three forms (docs/design/admin.md 6.3). Each saves itself and only its own fields, so a slow save of
// the settings never holds back the texts. The price is locked while the pack is on sale (the next buyer pays it), the
// address once the pack has ever been published (shared links point at it).

const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** Pealkiri, Lühikirjeldus, Kirjeldus, Millal mängida. */
export function PackTexts({ pack }: { pack: Pack }) {
  return (
    <AdminForm autosave action={savePackPartAction.bind(null, pack.id, "texts")} langSwitch>
      <I18nInput name="title" label="Pealkiri" defaultValue={pack.title} required maxLength={120} autoFocus={!pack.title.et} placeholder="Nt Esimene säde" />
      <I18nInput name="tagline" label="Lühikirjeldus" defaultValue={pack.tagline} maxLength={200} hint="Üks rida kaardi all." />
      <I18nInput name="description" label="Kirjeldus" defaultValue={pack.description} multiline rows={4} maxLength={4000} />
      <I18nInput name="usage" label="Millal mängida" defaultValue={pack.usage} maxLength={120} placeholder="Esimene kohtumine · 20–40 min" />
    </AdminForm>
  );
}

/** The inspector's settings: kind, intensity, price, preview, colour, featured, cover. */
export function PackSettings({ pack, hasContent }: { pack: Pack; hasContent: boolean }) {
  const kinds = PACK_KINDS.map((k) => ({ value: k, label: `${KIND_LABEL[k]} (${WORLD_LABEL[WORLD_OF_KIND[k]]})` }));
  // the price is locked while buyers can see it; a draft or archived pack takes a new price freely
  const onSale = pack.status === "published";
  return (
    // On a phone's "Seaded" view the groups are panels, sale first (phone-pass 3.9); on a wider screen one block as before.
    <AdminForm autosave action={savePackPartAction.bind(null, pack.id, "settings")}>
      <Group title="Tüüp" order={4}>
        <SelectInput
          name="kind"
          label="Tüüp ja maailm"
          options={kinds}
          defaultValue={pack.kind}
          hint={`${KIND_HINT[pack.kind]}${hasContent ? " Tüüpi saab muuta ainult siis, kui sisu sobib uude tüüpi." : ""}`}
        />
      </Group>
      <Group title="Intensiivsus" order={2}>
        <ScaleInput name="intensity" label="Intensiivsus" defaultValue={pack.intensity} words={INTENSITY_LABEL} />
      </Group>
      <Group title="Müük" order={1}>
        <div className={onSale ? undefined : ui.pair}>
          {onSale ? (
            <LockedField
              name="price"
              label="Hind"
              prefix="€"
              inputMode="decimal"
              defaultValue={euros(pack.priceCents)}
              unlockLabel="Muuda hinda"
              question="Muuta hinda?"
              questionBody="Pakk on poes: uus hind kehtib järgmisele ostjale kohe."
            />
          ) : (
            <TextInput name="price" label="Hind" defaultValue={euros(pack.priceCents)} inputMode="decimal" prefix="€" hint="0 = tasuta." />
          )}
          <TextInput name="previewCount" label="Proovikaarte" defaultValue={pack.previewCount} inputMode="numeric" hint="Enne ostu proovida." />
        </div>
      </Group>
      <Group title="Välimus" order={3}>
        <AccentInput defaultValue={pack.accent} />
        <CheckInput name="featured" label="Tõsta esile (avalehel ja poes ees)" defaultChecked={pack.featured} />
        <CoverUpload
          defaultValue={pack.coverKey}
          store={{
            title: pick(pack.title, "et") || "Nimetu pakk",
            kicker: getDict("et").common.worlds[WORLD_OF_KIND[pack.kind]].title,
            sub: pick(pack.tagline, "et"),
            fallback: packPhoto(pack),
          }}
        />
      </Group>
    </AdminForm>
  );
}

/** A group of settings: a panel with its title in a pack's "Seaded" view on a phone, nothing of its own elsewhere. */
function Group({ title, order, children }: { title: string; order: number; children: ReactNode }) {
  return (
    <section className={ui.group} style={{ order }} aria-label={title}>
      <h3 className={`${ui.groupTitle} ${ui.phoneOnly}`}>{title}</h3>
      {children}
    </section>
  );
}

/** The address. A draft's follows its Estonian title until edited by hand; a published one is locked. */
export function PackAddress({ pack }: { pack: Pack }) {
  const published = !!pack.publishedAt;
  return (
    // keyed by the address: when the title moves it, the field shows the new one after the page refreshes
    <AdminForm key={pack.slug} autosave action={savePackPartAction.bind(null, pack.id, "address")}>
      {published ? (
        <LockedField
          name="slug"
          label="Aadress"
          prefix="/packs/"
          defaultValue={pack.slug}
          unlockLabel="Muuda"
          question="Muuta aadressi?"
          questionBody="Vana aadress lakkab töötamast: jagatud lingid ja otsingumootorid viivad tühjale lehele."
        />
      ) : (
        <TextInput
          saveOnBlur
          name="slug"
          label="Aadress"
          defaultValue={pack.slug}
          prefix="/packs/"
          hint={pack.slug.startsWith("uus-pakk-") ? "Tekib pealkirjast." : "Tuleb pealkirjast, kuni muudad seda käsitsi."}
        />
      )}
    </AdminForm>
  );
}
