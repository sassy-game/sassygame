import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { PhotoPlace, type PlaceView } from "@/components/admin/photo-place";
import { PageHead, ui } from "@/components/admin/ui";
import { getDb } from "@/db/client";
import { loadPlaceValues, PLACE_DEFAULT, placeValueText, type PhotoPlace as Place } from "@/domain/site-photos";
import { savePhotoPlaceAction } from "../_actions/photos";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Pildid" };

type PlaceInfo = { place: Place; label: string; hint: string; views: PlaceView[] };

const WORLD_VIEWS: PlaceView[] = [
  { shape: "card", label: "Avalehel" },
  { shape: "wide", label: "Maailma lehe ülaosa" },
];

/** Every place, in the spot and shape it has on the site (a map of it), grouped as the visitor meets them. */
const HOME: PlaceInfo[] = [
  {
    place: "home-hero",
    label: "Esimene foto",
    hint: "Telefonis kogu esimene ekraan; arvutis kollaaži suur foto vasakul.",
    views: [
      { shape: "phone", label: "Telefonis" },
      { shape: "wide", label: "Arvutis, kollaaži suur foto" },
    ],
  },
  {
    place: "home-card",
    label: "Mängukaart",
    hint: "Ainult laial ekraanil: kaart pealkirja kohal. Kaardi lause tuleb ise sinu pakkidest, igal külastusel uus.",
    views: [{ shape: "card", label: "Laial ekraanil" }],
  },
  { place: "home-side-1", label: "Kollaaž, ülemine", hint: "Ainult laial ekraanil: suure foto kõrval paremal üleval.", views: [{ shape: "wide", label: "Laial ekraanil" }] },
  { place: "home-side-2", label: "Kollaaž, alumine", hint: "Ainult laial ekraanil: suure foto kõrval paremal all.", views: [{ shape: "wide", label: "Laial ekraanil" }] },
];
const WORLDS: PlaceInfo[] = [
  { place: "world-questions", label: "Küsimused", hint: "Maailma kaart avalehel ja Küsimuste lehe ülaosa.", views: WORLD_VIEWS },
  { place: "world-games", label: "Väljakutsed", hint: "Maailma kaart avalehel ja Väljakutsete lehe ülaosa.", views: WORLD_VIEWS },
  { place: "world-room", label: "Mängutuba", hint: "Maailma kaart avalehel ja Mängutoa lehe ülaosa.", views: WORLD_VIEWS },
];
const FIRST: PlaceInfo[] = [
  { place: "welcome", label: "Vanuse kontroll", hint: "Esimene ekraan, kus küsitakse, kas oled 18-aastane.", views: [{ shape: "phone", label: "Telefonis" }] },
  { place: "task", label: "Üllatuskaart mängus", hint: "Üllatus- ja tegevuskaardi taust mängu ajal.", views: [{ shape: "card", label: "Mängus" }] },
];

export default async function PhotosPage() {
  if (!(await adminPage("/admin/photos"))) return null;
  const values = await loadPlaceValues(getDb());
  const place = (p: PlaceInfo) => {
    const v = values[p.place];
    return (
      <AdminForm key={p.place} autosave action={savePhotoPlaceAction.bind(null, p.place)}>
        <PhotoPlace label={p.label} hint={p.hint} views={p.views} defaultValue={v ? placeValueText(v) : ""} fallback={PLACE_DEFAULT[p.place]} />
      </AdminForm>
    );
  };
  return (
    <>
      <PageHead title="Pildid" lead="Iga foto on siin samas kohas ja kujus nagu saidil. Vajuta fotole, et see vahetada; valik salvestub kohe." />
      <p className={ui.hint}> Paki ja stsenaariumi
        pilt (ka mängu taust selle paki ajal) on paki enda lehel: <Link href="/admin/packs">Pakid</Link>, siis pakk, siis „Kaanepilt“.
      </p>
      <div className={ui.map}>
        <section className={ui.mapGroup} aria-labelledby="map-home">
          <h2 id="map-home">
            Avaleht<small>nii nagu laial ekraanil; telefonis on esimene foto üksi kogu ekraanil</small>
          </h2>
          <div className={ui.mapCollage}>{HOME.map(place)}</div>
        </section>
        <div className={ui.mapPair}>
          <section className={ui.mapGroup} aria-labelledby="map-worlds">
            <h2 id="map-worlds">
              Kolm maailma<small>kaart avalehel ja maailma lehe ülaosa</small>
            </h2>
            <div className={ui.mapRow}>{WORLDS.map(place)}</div>
          </section>
          <section className={ui.mapGroup} aria-labelledby="map-first">
            <h2 id="map-first">Esimene külastus ja mäng</h2>
            <div className={ui.mapRow}>{FIRST.map(place)}</div>
          </section>
        </div>
      </div>
    </>
  );
}
