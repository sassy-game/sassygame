import { mediaUrl } from "@/components/content/format";
import { WORLD_OF_KIND, type PackKind, type World } from "@/domain/game-kinds";

/**
 * The photos of direction F ("Quiet red", docs/design/direction-f.md), in public/photos as WebP at up to 1000 px and
 * 480 px wide, all in the site's colours (black, one red) and without any text on them.
 *
 * Two sets (16.12): the owner's own photos (FIRST) are what a visitor sees first: the home page, the three worlds, the
 * age screen. The generated photos (GENERATED) dress the packs, the scenarios and the cards in play.
 */
export const FIRST = ["red-kiss", "red-hands", "silk", "rope-wrists", "silhouettes", "rose-petals", "hand", "tiptoe"] as const;
export const GENERATED = [
  "bare-back", "blindfold-close", "blindfold-coat", "closeness", "collar", "doorway", "feather", "feather-close",
  "foreheads", "heel", "ice", "knee", "masquerade", "neck", "profile-left", "profile-red", "profile-right",
  "ribbon-hands", "ribbon-wrists", "rose",
] as const;
export const PHOTOS = [...FIRST, ...GENERATED] as const;
export type PhotoName = (typeof PHOTOS)[number];

/**
 * What an <img> needs. `position` keeps the subject in frame when the photo is cropped (object-position). `wide`: a
 * 16:9 version of a tall photo, for a place that fills a whole wide screen with it (Home's first screen).
 */
export type PhotoSource = { src: string; srcSet?: string; position?: string; wide?: { src: string; srcSet: string } };

/** Where the subject sits in the photos that are not centred. */
const FOCUS: Partial<Record<PhotoName, string>> = {
  "red-kiss": "38% 30%",
  silk: "48% 45%",
  "red-hands": "55% 45%",
  "rope-wrists": "56% 50%",
  silhouettes: "50% 38%",
  hand: "40% 55%",
  "profile-left": "30% 25%",
  "profile-right": "70% 25%",
  "blindfold-coat": "50% 25%",
  masquerade: "50% 30%",
  neck: "50% 30%",
  closeness: "50% 18%",
  foreheads: "50% 30%",
};

/**
 * The owner's photos come in four widths (480, 960, 1600, 2400), so a wide or sharp screen gets a big, clean file:
 * they are the first thing a visitor sees, often across a whole desktop screen (a world's top photo), where a 1600 px
 * file was stretched and looked grainy (17.12). Her small web copies were cleaned of grain before they were enlarged
 * (the script is kept with the originals, outside the repository). "silk", "red-hands" (17.12) and "rope-wrists" (18.12)
 * are new wide pictures in the spirit of hers, made big from the start: no cleaning needed. The generated ones come in
 * two widths (480, 1000).
 */
const FIRST_SET: ReadonlySet<PhotoName> = new Set(FIRST);

/**
 * The tall photos that also have a wide (16:9) version, `<name>-wide{-960,,-1920}.webp`, for a computer screen.
 * red-kiss: a sharper 1920x1080 picture of the same kiss, faces centred, the red light behind them (18.12, from the
 * owner's side; the 1920 file is theirs untouched, the smaller ones are made from it). Its original is kept with the
 * owner's photos.
 */
const HAS_WIDE: ReadonlySet<PhotoName> = new Set(["red-kiss"]);

export function photo(name: PhotoName): PhotoSource {
  const p = `/photos/${name}`;
  const srcSet = FIRST_SET.has(name)
    ? `${p}-480.webp 480w, ${p}-960.webp 960w, ${p}.webp 1600w, ${p}-2400.webp 2400w`
    : `${p}-480.webp 480w, ${p}.webp 1000w`;
  const w = `${p}-wide`;
  const wide = HAS_WIDE.has(name) ? { src: `${w}.webp`, srcSet: `${w}-960.webp 960w, ${w}.webp 1600w, ${w}-1920.webp 1920w` } : undefined;
  return { src: `${p}.webp`, srcSet, position: FOCUS[name], ...(wide && { wide }) };
}

/**
 * The places on the site and in play that show one photo each (not a pack's or a scenario's own cover). The owner can
 * change each in the admin (Pildid, domain/site-photos.ts); these are the defaults until she does.
 */
export const MAIN_PLACES = [
  "home-hero", "world-questions", "world-games", "world-room", "welcome", "task",
  "who-night", "who-date", "who-young", "who-long",
] as const;
export type MainPlace = (typeof MAIN_PLACES)[number];

/**
 * A world's page shows up to five photos at its top, one after another (Maria, 21.12: "3-5, only for the look"). The
 * first is the world's own place ("world-<world>"), also its card on Home; these four come after it on its page, and
 * the owner can leave any of them out ("Ära näita" in Pildid).
 */
export const EXTRA_PLACES = [
  "world-questions-2", "world-questions-3", "world-questions-4", "world-questions-5",
  "world-games-2", "world-games-3", "world-games-4", "world-games-5",
  "world-room-2", "world-room-3", "world-room-4", "world-room-5",
] as const;
export type ExtraPlace = (typeof EXTRA_PLACES)[number];

export const PHOTO_PLACES = [...MAIN_PLACES, ...EXTRA_PLACES] as const;
export type PhotoPlace = (typeof PHOTO_PLACES)[number];
export const isExtraPlace = (p: PhotoPlace): p is ExtraPlace => (EXTRA_PLACES as readonly string[]).includes(p);

export const PLACE_DEFAULT: Record<PhotoPlace, PhotoName> = {
  /** The first screen of Home, a tall photo (18.12: one photo, in place of the collage of three and a game card). */
  "home-hero": "red-kiss",
  /** A world's photo card on Home and the first photo at the top of its page. Questions: the couple close (Dim, 21.12). */
  "world-questions": "closeness",
  "world-games": "red-hands",
  "world-room": "rope-wrists",
  /** The welcome (age) screen. */
  welcome: "silhouettes",
  /** A task card ("surprise") in play. */
  task: "ice",
  /** Home, "Kellele mäng sobib?" (Maria, 23.12): one for each of the four (domain/who-for.ts). */
  "who-night": "masquerade",
  "who-date": "knee",
  "who-young": "red-kiss",
  "who-long": "foreheads",
  /** The other photos at the top of a world's page, from that world's own set. */
  "world-questions-2": "foreheads",
  "world-questions-3": "profile-left",
  "world-questions-4": "neck",
  "world-questions-5": "bare-back",
  "world-games-2": "heel",
  "world-games-3": "ribbon-wrists",
  "world-games-4": "profile-red",
  "world-games-5": "ice",
  "world-room-2": "masquerade",
  "world-room-3": "blindfold-close",
  "world-room-4": "feather",
  "world-room-5": "doorway",
};

export const worldPlace = (w: World): MainPlace => `world-${w}`;
/** The four places after a world's first photo, in their order on its page. */
export const worldExtraPlaces = (w: World): ExtraPlace[] => [2, 3, 4, 5].map((n) => `world-${w}-${n}` as ExtraPlace);

/** The demo packs and scenarios (db/seed.ts) have a photo chosen for them. */
const CHOSEN: Record<string, PhotoName> = {
  "first-spark": "rose",
  "after-dark": "hand",
  "date-night-choices": "heel",
  "how-well-do-you-know-me": "neck",
  "dare-a-little": "ribbon-wrists",
  "surprise-draw": "collar",
  "starter-room": "doorway",
  "strangers-at-the-bar": "masquerade",
  "slow-evening": "feather",
  "first-evening": "blindfold-coat",
  "eyes-closed": "blindfold-close",
  // the owner's own pack, until she uploads its cover
  pussypedia: "rose-petals",
};

/** Every other pack gets one from its world's set, the same one each time (picked by its slug). */
const POOL: Record<World, PhotoName[]> = {
  questions: ["closeness", "foreheads", "neck", "profile-left", "profile-right", "bare-back", "rose"],
  games: ["heel", "ribbon-wrists", "ice", "collar", "profile-red", "knee", "ribbon-hands"],
  room: ["masquerade", "feather", "blindfold-close", "doorway", "blindfold-coat", "feather-close", "knee"],
};

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** The photo for a slug: the chosen one for a demo pack, else one from the world's set. */
export function photoNameFor(slug: string, world: World): PhotoName {
  const pool = POOL[world];
  return CHOSEN[slug] ?? pool[hash(slug) % pool.length];
}

/** A pack's photo: its own cover from the admin when it has one, else one of ours. */
export function packPhoto(pack: { slug: string; kind: PackKind; coverKey: string | null }): PhotoSource {
  if (pack.coverKey) return { src: mediaUrl(pack.coverKey) };
  return photo(photoNameFor(pack.slug, WORLD_OF_KIND[pack.kind]));
}

const WORLDS: readonly World[] = ["questions", "games", "room"];

/** A steady world per article: the tint behind its photo and the photos it can get, so the list is not one colour. */
export const postWorld = (slug: string): World => WORLDS[hash(slug) % WORLDS.length];

/** An article's photo until it has its own cover. */
export const postPhoto = (slug: string): PhotoSource => photo(photoNameFor(slug, postWorld(slug)));

/** A GAME ROOM scenario's photo, the same way. */
export function scenarioPhoto(scenario: { slug: string; coverKey: string | null }): PhotoSource {
  if (scenario.coverKey) return { src: mediaUrl(scenario.coverKey) };
  return photo(photoNameFor(scenario.slug, "room"));
}
