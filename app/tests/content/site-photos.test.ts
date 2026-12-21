import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { photo, PHOTO_PLACES } from "@/components/photo/photos";
import { loadPlaceValues, loadSitePhotos, parsePlaceValue, PLACE_DEFAULT, savePlace, worldPhotos } from "@/domain/site-photos";
import { mediaUrl } from "@/server/media-url";
import { makeTestDb } from "../helpers/db";

const KEY = "covers/0b0e2f4a-1c2d-4e5f-8a9b-0c1d2e3f4a5b.webp";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe("photo places (Pildid)", () => {
  test("every place shows its default until the owner changes it", async () => {
    const photos = await loadSitePhotos(db);
    for (const place of PHOTO_PLACES) expect(photos[place]).toEqual(photo(PLACE_DEFAULT[place]));
  });

  test("one of our photos, or her own upload, replaces only that place", async () => {
    expect((await savePlace(db, "home-hero", "photo:tiptoe")).ok).toBe(true);
    expect((await savePlace(db, "task", `media:${KEY}`)).ok).toBe(true);
    const photos = await loadSitePhotos(db);
    expect(photos["home-hero"]).toEqual(photo("tiptoe"));
    expect(photos.task).toEqual({ src: mediaUrl(KEY) });
    expect(photos.welcome).toEqual(photo(PLACE_DEFAULT.welcome));
  });

  test("an empty value goes back to the default", async () => {
    await savePlace(db, "home-hero", "");
    const values = await loadPlaceValues(db);
    expect(values["home-hero"]).toBeNull();
    expect(values.task).toEqual({ media: KEY });
  });

  test("a value that is not a photo of ours or an upload key is refused and changes nothing", async () => {
    const r = await savePlace(db, "task", "media:../../etc/passwd");
    expect(r.ok).toBe(false);
    expect((await savePlace(db, "task", "photo:no-such-photo")).ok).toBe(false);
    expect((await loadPlaceValues(db)).task).toEqual({ media: KEY });
  });

  test("a world's page: five photos by default; an extra one can be left out, the world's own photo cannot", async () => {
    expect(worldPhotos(await loadSitePhotos(db), "questions")).toHaveLength(5);
    expect(Object.values(PLACE_DEFAULT)).not.toContain("silk");
    expect((await savePlace(db, "world-questions-3", "none")).ok).toBe(true);
    expect((await savePlace(db, "world-questions", "none")).ok).toBe(false);
    const photos = await loadSitePhotos(db);
    expect(photos["world-questions-3"]).toBeNull();
    expect(worldPhotos(photos, "questions")).toEqual([
      photo(PLACE_DEFAULT["world-questions"]),
      photo(PLACE_DEFAULT["world-questions-2"]),
      photo(PLACE_DEFAULT["world-questions-4"]),
      photo(PLACE_DEFAULT["world-questions-5"]),
    ]);
    await savePlace(db, "world-questions-3", "");
    expect(worldPhotos(await loadSitePhotos(db), "questions")).toHaveLength(5);
  });

  test("a stored value that no longer exists (a removed photo) counts as the default", () => {
    expect(parsePlaceValue("photo:kissred")).toBeNull();
    expect(parsePlaceValue(42)).toBeNull();
    expect(parsePlaceValue("photo:silk")).toEqual({ photo: "silk" });
  });
});
