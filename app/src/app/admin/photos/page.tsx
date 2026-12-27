import type { Metadata } from "next";
import Link from "next/link";
import { AdminForm } from "@/components/admin/admin-form";
import { PhotoPlace, type PlaceView } from "@/components/admin/photo-place";
import { PageHead, ui } from "@/components/admin/ui";
import { getDb } from "@/db/client";
import { WORLDS as WORLD_KEYS } from "@/domain/game-kinds";
import { loadPlaceValues, PLACE_DEFAULT, placeValueText, worldExtraPlaces, type PhotoPlace as Place } from "@/domain/site-photos";
import { savePhotoPlaceAction } from "../_actions/photos";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Pildid" };

type PlaceInfo = { place: Place; label: string; hint: string; views: PlaceView[]; hideable?: boolean };

const WORLD_VIEWS: PlaceView[] = [
  { shape: "card", label: "Arvutis" },
  { shape: "wide", label: "Telefonis ja maailma lehel" },
];

/** Every place, in the spot and shape it has on the site (a map of it), grouped as the visitor meets them. */
const HOME: PlaceInfo[] = [
  {
    place: "home-hero",
    label: "Esimene foto",
    hint: "Avalehe esimene ekraan, üle kogu ekraani, tekst all vasakul. Telefon näitab foto keskosa püstiselt, arvuti kogu laiuses.",
    views: [
      { shape: "phone", label: "Telefonis" },
      { shape: "wide", label: "Arvutis", wide: true },
    ],
  },
];
const WORLDS: PlaceInfo[] = [
  { place: "world-questions", label: "Küsimused", hint: "Maailma kaart avalehel ja Küsimuste lehe ülaosa esimene foto.", views: WORLD_VIEWS },
  { place: "world-games", label: "Väljakutsed", hint: "Maailma kaart avalehel ja Väljakutsete lehe ülaosa esimene foto.", views: WORLD_VIEWS },
  { place: "world-room", label: "Mängutuba", hint: "Maailma kaart avalehel ja Mängutoa lehe ülaosa esimene foto.", views: WORLD_VIEWS },
];
/** The four photos after each world's first one, at the top of its page: they take turns there by themselves. */
const WORLD_NAME = { questions: "Küsimused", games: "Väljakutsed", room: "Mängutuba" } as const;
const WORLD_PAGE = { questions: "Küsimuste", games: "Väljakutsete", room: "Mängutoa" } as const;
const EXTRA = WORLD_KEYS.map((w) => ({
  world: w,
  places: worldExtraPlaces(w).map(
    (place, i): PlaceInfo => ({
      place,
      label: `${WORLD_NAME[w]} ${i + 2}`,
      hint: `${WORLD_PAGE[w]} lehe ülaosas vahetuvad fotod ise. „Ära näita“ jätab selle foto lehelt ära.`,
      views: [{ shape: "wide", label: "Maailma lehe ülaosas" }],
      hideable: true,
    }),
  ),
}));
/** Home's "Kellele mäng sobib?": one photo for each of the four; their names and texts are on their own page. */
const WHO_VIEWS: PlaceView[] = [
  { shape: "wide", label: "Telefonis" },
  { shape: "card", label: "Arvutis" },
];
const WHO: PlaceInfo[] = [
  { place: "who-date", label: "Kohting", hint: "Avaleht, „Kellele mäng sobib?“, esimene nimi.", views: WHO_VIEWS },
  { place: "who-night", label: "Üheöösuhe", hint: "Avaleht, „Kellele mäng sobib?“, teine nimi.", views: WHO_VIEWS },
  { place: "who-young", label: "Noor paar", hint: "Avaleht, „Kellele mäng sobib?“, kolmas nimi.", views: WHO_VIEWS },
  { place: "who-long", label: "Kaua koos", hint: "Avaleht, „Kellele mäng sobib?“, neljas nimi.", views: WHO_VIEWS },
];
const FIRST: PlaceInfo[] = [
  { place: "welcome", label: "Vanuse kontroll", hint: "Esimene ekraan, kus küsitakse, kas oled 18-aastane.", views: [{ shape: "phone", label: "Telefonis" }] },
];

export default async function PhotosPage() {
  if (!(await adminPage("/admin/photos"))) return null;
  const values = await loadPlaceValues(getDb());
  const place = (p: PlaceInfo) => {
    const v = values[p.place];
    return (
      <AdminForm key={p.place} autosave action={savePhotoPlaceAction.bind(null, p.place)}>
        <PhotoPlace
          label={p.label}
          hint={p.hint}
          views={p.views}
          defaultValue={v ? placeValueText(v) : ""}
          fallback={PLACE_DEFAULT[p.place]}
          hideable={p.hideable}
        />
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
            Avaleht<small>esimene ekraan</small>
          </h2>
          <div className={ui.mapRow}>{HOME.map(place)}</div>
        </section>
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
        <section className={`${ui.mapGroup} ${ui.mapWide}`} aria-labelledby="map-who">
          <h2 id="map-who">
            Kellele mäng sobib?<small>avalehel; nimed ja tekstid muudad „Lehtede“ all</small>
          </h2>
          <div className={ui.mapRow}>{WHO.map(place)}</div>
        </section>
        <section className={`${ui.mapGroup} ${ui.mapWide}`} aria-labelledby="map-pages">
          <h2 id="map-pages">
            Maailmade lehed<small>veel kuni neli fotot lehe ülaosas, vahetuvad ise</small>
          </h2>
          {EXTRA.map((x) => (
            <div key={x.world} className={ui.mapWorld}>
              <h3>{WORLD_NAME[x.world]}</h3>
              <div className={ui.mapRow}>{x.places.map(place)}</div>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
