import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { PhotoPlace } from "@/components/admin/photo-place";
import { PageHead, ui } from "@/components/admin/ui";
import { getDb } from "@/db/client";
import { loadPlaceValues, PLACE_DEFAULT, placeValueText, type PhotoPlace as Place } from "@/domain/site-photos";
import { savePhotoPlaceAction } from "../_actions/photos";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Pildid" };

type PlaceInfo = { place: Place; label: string; hint: string; shape?: "tall" | "wide" };

/** Every place, grouped as the visitor meets them. */
const GROUPS: { title: string; places: PlaceInfo[] }[] = [
  {
    title: "Avaleht",
    places: [
      { place: "home-hero", label: "Esimene foto", hint: "Telefonis kogu esimene ekraan; arvutis kollaaži suur foto vasakul." },
      { place: "home-side-1", label: "Kollaaž, ülemine", hint: "Ainult laial ekraanil: suure foto kõrval paremal üleval.", shape: "wide" },
      { place: "home-side-2", label: "Kollaaž, alumine", hint: "Ainult laial ekraanil: suure foto kõrval paremal all.", shape: "wide" },
    ],
  },
  {
    title: "Kolm maailma",
    places: [
      { place: "world-questions", label: "Küsimused", hint: "Maailma kaart avalehel ja Küsimuste lehe ülaosa." },
      { place: "world-games", label: "Väljakutsed", hint: "Maailma kaart avalehel ja Väljakutsete lehe ülaosa." },
      { place: "world-room", label: "Mängutuba", hint: "Maailma kaart avalehel ja Mängutoa lehe ülaosa." },
    ],
  },
  {
    title: "Esimene külastus ja mäng",
    places: [
      { place: "welcome", label: "Vanuse kontroll", hint: "Esimene ekraan, kus küsitakse, kas oled 18-aastane." },
      { place: "task", label: "Üllatuskaart mängus", hint: "Üllatus- ja tegevuskaardi taust mängu ajal." },
    ],
  },
];

export default async function PhotosPage() {
  if (!(await adminPage("/admin/photos"))) return null;
  const values = await loadPlaceValues(getDb());
  return (
    <>
      <PageHead title="Pildid" />
      <p className={ui.hint}>
        Iga koha pilt muutub kohe, kui valid. Oma pilt: JPEG, PNG või WebP kuni 5 MB. Paki ja stsenaariumi pilt (ka mängu taust selle paki ajal)
        on paki enda lehel: <Link href="/admin/packs">Pakid</Link>, siis pakk, siis „Kaanepilt“.
      </p>
      {GROUPS.map((g) => (
        <section key={g.title} className={ui.section}>
          <div className={ui.sectionHead}>
            <h2>{g.title}</h2>
          </div>
          <div className={ui.places}>
            {g.places.map((p) => {
              const v = values[p.place];
              return (
                <AdminForm key={p.place} autosave action={savePhotoPlaceAction.bind(null, p.place)}>
                  <PhotoPlace label={p.label} hint={p.hint} shape={p.shape} defaultValue={v ? placeValueText(v) : ""} fallback={PLACE_DEFAULT[p.place]} />
                </AdminForm>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
