// The public address of an uploaded image, and the rule for what a media key may be. Pure (no Node APIs), so client
// components (the admin's cover preview) may import it as well as the server. server/media.ts re-exports both.

/** covers/<uuid>.<jpg|png|webp>: the only keys putMedia makes and the only ones /media serves. */
const MEDIA_KEY = /^covers\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export const isMediaKey = (key: unknown): key is string => typeof key === "string" && MEDIA_KEY.test(key);

/** "/media/covers/<uuid>.webp" for a stored key; "" for an empty or foreign key (so a bad value never points elsewhere). */
export function mediaUrl(key: string | null | undefined): string {
  if (!isMediaKey(key)) return "";
  return `/media/${key}`;
}
