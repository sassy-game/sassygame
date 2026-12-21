import { eq } from "drizzle-orm";
import type { Q } from "@/db/client";
import { settings } from "@/db/schema";
import {
  isExtraPlace,
  photo,
  PHOTO_PLACES,
  PHOTOS,
  PLACE_DEFAULT,
  worldExtraPlaces,
  worldPlace,
  type ExtraPlace,
  type MainPlace,
  type PhotoName,
  type PhotoPlace,
  type PhotoSource,
} from "@/components/photo/photos";
import type { World } from "./game-kinds";
import { logFailure } from "@/server/log";
import { isMediaKey, mediaUrl } from "@/server/media-url";
import { pg } from "./admin/db";
import type { FormResult } from "./admin/form";

// The photo of every place on the site and in play that is not a pack's or a scenario's own cover. The owner changes
// them herself in the admin (Pildid): her own upload, one of our photos, or back to the default. Stored as one settings
// row ("photos"): { place: "photo:<name>" | "media:<key>" | "none" }; a place that is missing shows its default. "none"
// (not shown) is only for the extra photos at the top of a world's page: every other place always has a photo.

export { PHOTO_PLACES, PLACE_DEFAULT, worldPlace, worldExtraPlaces, isExtraPlace, type PhotoPlace };
export const isPhotoPlace = (v: unknown): v is PhotoPlace => typeof v === "string" && (PHOTO_PLACES as readonly string[]).includes(v);

/** The photo of every place; an extra photo of a world's page the owner left out is null. */
export type SitePhotos = Record<MainPlace, PhotoSource> & Record<ExtraPlace, PhotoSource | null>;
/** What is stored per place: one of ours, an upload, or (an extra photo of a world's page) none. */
export type PlaceValue = { photo: PhotoName } | { media: string } | { none: true };

const KEY = "photos";
const isPhotoName = (v: unknown): v is PhotoName => typeof v === "string" && (PHOTOS as readonly string[]).includes(v);

/** A stored text as a value; anything unknown (an old name, a broken key) counts as not set. */
export function parsePlaceValue(raw: unknown): PlaceValue | null {
  if (typeof raw !== "string") return null;
  if (raw === "none") return { none: true };
  if (raw.startsWith("photo:")) {
    const name = raw.slice(6);
    return isPhotoName(name) ? { photo: name } : null;
  }
  if (raw.startsWith("media:")) {
    const key = raw.slice(6);
    return isMediaKey(key) ? { media: key } : null;
  }
  return null;
}

export const placeValueText = (v: PlaceValue): string => ("none" in v ? "none" : "photo" in v ? `photo:${v.photo}` : `media:${v.media}`);

export function placeSource(place: PhotoPlace, value: PlaceValue | null): PhotoSource | null {
  if (!value) return photo(PLACE_DEFAULT[place]);
  if ("none" in value) return isExtraPlace(place) ? null : photo(PLACE_DEFAULT[place]);
  return "photo" in value ? photo(value.photo) : { src: mediaUrl(value.media) };
}

/** Every place's stored value (null: the default). */
export async function loadPlaceValues(db: Q): Promise<Record<PhotoPlace, PlaceValue | null>> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY)).limit(1);
  const stored = (row?.value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(PHOTO_PLACES.map((p) => [p, parsePlaceValue(stored[p])])) as Record<PhotoPlace, PlaceValue | null>;
}

export const defaultSitePhotos = (): SitePhotos =>
  Object.fromEntries(PHOTO_PLACES.map((p) => [p, placeSource(p, null)])) as SitePhotos;

/** The photos at the top of a world's page, in order: its own first, then the extra ones the owner kept. */
export const worldPhotos = (photos: SitePhotos, w: World): PhotoSource[] => [
  photos[worldPlace(w)],
  ...worldExtraPlaces(w).flatMap((p) => photos[p] ?? []),
];

/** The photo to show in every place. */
export async function loadSitePhotos(db: Q): Promise<SitePhotos> {
  const values = await loadPlaceValues(db);
  return Object.fromEntries(PHOTO_PLACES.map((p) => [p, placeSource(p, values[p])])) as SitePhotos;
}

/** The same for a page that must show even when the database fails: the defaults then (logged). */
export async function sitePhotosOrDefault(db: Q): Promise<SitePhotos> {
  try {
    return await loadSitePhotos(db);
  } catch (e) {
    logFailure("[photos] loading the photo places failed", e);
    return defaultSitePhotos();
  }
}

/**
 * Saves one place. `raw` is what the admin's field holds: "" for the default, "photo:<name>", "media:<key>" or (an extra
 * photo of a world's page) "none".
 * The other places stay as they are.
 */
export async function savePlace(db: Q, place: PhotoPlace, raw: string, now = new Date()): Promise<FormResult<PlaceValue | null>> {
  const text = raw.trim();
  const value = text === "" ? null : parsePlaceValue(text);
  if (text !== "" && !value) return { ok: false, errors: { value: "Vigane pilt, vali või laadi see uuesti." } };
  if (value && "none" in value && !isExtraPlace(place)) return { ok: false, errors: { value: "Siin peab foto olema." } };
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY)).limit(1);
  const stored = { ...((row?.value ?? {}) as Record<string, unknown>) };
  if (value) stored[place] = placeValueText(value);
  else delete stored[place];
  await pg(db)
    .insert(settings)
    .values({ key: KEY, value: stored, updatedAt: now })
    .onConflictDoUpdate({ target: settings.key, set: { value: stored, updatedAt: now } });
  const message = !value ? "Vaikimisi pilt tagasi." : "none" in value ? "Seda fotot ei näidata." : "Pilt vahetatud.";
  return { ok: true, value, message };
}
