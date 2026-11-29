import { isMediaKey, mediaUrl } from "./media-url";
import { mediaStore, type MediaStore } from "./media-store";

// Uploaded images (pack, scenario and article covers). Stored in R2 or, in development, in a folder (server/media-store.ts),
// served by /media/<key> (src/app/media/[...key]/route.ts). The admin's browser makes big photos smaller first
// (components/admin/cover-upload.tsx), but nothing it says is trusted: putMedia checks the type, the size and the first
// bytes itself. Keys are covers/<random uuid>.<ext>, never the uploaded file's name.

export { isMediaKey, mediaUrl };

/** The largest image accepted (5 MB). */
export const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

export const MEDIA_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export type MediaType = keyof typeof MEDIA_TYPES;
const TYPE_OF_EXT: Record<string, MediaType> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

const isMediaType = (type: string): type is MediaType => Object.hasOwn(MEDIA_TYPES, type);

/** Why an upload was refused: not JPEG/PNG/WebP, over 5 MB, empty, or bytes that are not the declared type. */
export type UploadReason = "type" | "size" | "empty" | "content";

export class UploadError extends Error {
  constructor(readonly reason: UploadReason) {
    super(`upload refused: ${reason}`);
    this.name = "UploadError";
  }
}

/** No store is set up (production without the R2 variables, or only some of them). */
export class NoMediaStoreError extends Error {
  constructor() {
    super("no media store");
    this.name = "NoMediaStoreError";
  }
}

const startsWith = (bytes: Uint8Array, sig: number[], at = 0) => bytes.length >= at + sig.length && sig.every((b, i) => bytes[at + i] === b);

/** Do the first bytes match the declared type? JPEG FF D8 FF, PNG 89 50 4E 47 0D 0A 1A 0A, WebP "RIFF" <size> "WEBP". */
export function hasImageSignature(type: MediaType, head: Uint8Array): boolean {
  switch (type) {
    case "image/jpeg":
      return startsWith(head, [0xff, 0xd8, 0xff]);
    case "image/png":
      return startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "image/webp":
      return startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8);
  }
}

/**
 * Stores an uploaded image and returns its key (covers/<uuid>.<ext>). Throws UploadError for a type other than
 * JPEG/PNG/WebP, an empty file, one over 5 MB or bytes that are not the declared type; NoMediaStoreError when there is no
 * store; whatever the store throws otherwise. `store` is for tests.
 */
export async function putMedia(file: File, store: MediaStore | null = mediaStore()): Promise<string> {
  const type = file.type;
  if (!isMediaType(type)) throw new UploadError("type");
  if (file.size === 0) throw new UploadError("empty");
  if (file.size > MAX_MEDIA_BYTES) throw new UploadError("size");
  const bytes = await file.arrayBuffer();
  if (!hasImageSignature(type, new Uint8Array(bytes, 0, Math.min(16, bytes.byteLength)))) throw new UploadError("content");
  if (!store) throw new NoMediaStoreError();
  const key = `covers/${crypto.randomUUID()}.${MEDIA_TYPES[type]}`;
  await store.put(key, bytes, type);
  return key;
}

// ---------- GET /media/<key> ----------

/** A key never changes its bytes (a new upload gets a new key): browsers and the CDN may keep it for a year. */
export const MEDIA_CACHE = "public, max-age=31536000, immutable";

/** An image is only ever shown inside our pages; this keeps a crafted file from running as a document. */
export const MEDIA_CSP = "default-src 'none'; sandbox";

const notFound = () =>
  new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });

/**
 * The answer for /media/<key>: 404 unless the key is one putMedia makes and the object exists; otherwise the bytes with
 * the type of the key's extension, nosniff, a sandboxing CSP and the immutable cache header (also for Vercel's CDN, which
 * caches a function's answer only when told to). A 404 stays no-store, so an image asked for too early is not remembered.
 */
export async function serveMedia(store: MediaStore | null, key: string): Promise<Response> {
  if (!isMediaKey(key) || !store) return notFound();
  const object = await store.get(key);
  if (!object) return notFound();
  const contentType = TYPE_OF_EXT[key.slice(key.lastIndexOf(".") + 1)];
  return new Response(object.body, {
    headers: {
      "content-type": contentType,
      "cache-control": MEDIA_CACHE,
      "vercel-cdn-cache-control": MEDIA_CACHE,
      ...(object.etag ? { etag: object.etag } : {}),
      "x-content-type-options": "nosniff",
      "content-security-policy": MEDIA_CSP,
    },
  });
}
