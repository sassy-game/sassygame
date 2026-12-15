import { mediaUrl } from "@/components/content/format";
import { WORLD_OF_KIND, type PackKind, type World } from "@/domain/game-kinds";

/**
 * The photos of direction F ("Quiet red", docs/design/direction-f.md): 18 photos generated for SASSYGAME, all with the
 * quiet red grade, in public/photos as WebP at 1000 px and 480 px wide. Never the owner's own reference photos.
 */
export const PHOTOS = [
  "blindfold", "cherries", "dance", "embrace", "feet", "footsie", "glasses", "kiss", "kissred",
  "mask", "mirror", "petal", "pomegranate", "rings", "rope", "shoulder", "tie", "whisper",
] as const;
export type PhotoName = (typeof PHOTOS)[number];

/** What an <img> needs. `position` keeps the subject in frame when the photo is cropped (object-position). */
export type PhotoSource = { src: string; srcSet?: string; position?: string };

/** Where the subject sits in the photos that are not centred. */
const FOCUS: Partial<Record<PhotoName, string>> = {
  dance: "50% 30%",
  mirror: "50% 30%",
  mask: "50% 30%",
  rope: "50% 30%",
  shoulder: "50% 35%",
  blindfold: "50% 15%",
};

export function photo(name: PhotoName): PhotoSource {
  return { src: `/photos/${name}.webp`, srcSet: `/photos/${name}-480.webp 480w, /photos/${name}.webp 1000w`, position: FOCUS[name] };
}

/** The world's photo card on Home. */
export const WORLD_CARD: Record<World, PhotoName> = { questions: "whisper", games: "dance", room: "mirror" };
/** The photo at the top of the world's page. */
export const WORLD_HERO: Record<World, PhotoName> = { questions: "whisper", games: "dance", room: "rope" };
/** The welcome (age) screen. */
export const WELCOME: PhotoName = "mask";
/** A task card ("surprise") in play. */
export const TASK: PhotoName = "blindfold";

/** The demo packs and scenarios (db/seed.ts) have a photo chosen for them. */
const CHOSEN: Record<string, PhotoName> = {
  "first-spark": "glasses",
  "after-dark": "shoulder",
  "date-night-choices": "pomegranate",
  "how-well-do-you-know-me": "embrace",
  "dare-a-little": "footsie",
  "surprise-draw": "cherries",
  "starter-room": "rope",
  "strangers-at-the-bar": "mirror",
  "slow-evening": "feet",
};

/** Every other pack gets one from its world's set, the same one each time (picked by its slug). */
const POOL: Record<World, PhotoName[]> = {
  questions: ["glasses", "shoulder", "embrace", "whisper", "kiss", "petal", "rings"],
  games: ["pomegranate", "footsie", "cherries", "kissred", "dance", "kiss", "petal"],
  room: ["rope", "mirror", "feet", "tie", "blindfold", "mask", "rings"],
};

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** The generated photo for a slug: the chosen one for a demo pack, else one from the world's set. */
export function photoNameFor(slug: string, world: World): PhotoName {
  const pool = POOL[world];
  return CHOSEN[slug] ?? pool[hash(slug) % pool.length];
}

/** A pack's photo: its own cover from the admin when it has one, else a generated photo. */
export function packPhoto(pack: { slug: string; kind: PackKind; coverKey: string | null }): PhotoSource {
  if (pack.coverKey) return { src: mediaUrl(pack.coverKey) };
  return photo(photoNameFor(pack.slug, WORLD_OF_KIND[pack.kind]));
}

/** A GAME ROOM scenario's photo, the same way. */
export function scenarioPhoto(scenario: { slug: string; coverKey: string | null }): PhotoSource {
  if (scenario.coverKey) return { src: mediaUrl(scenario.coverKey) };
  return photo(photoNameFor(scenario.slug, "room"));
}
