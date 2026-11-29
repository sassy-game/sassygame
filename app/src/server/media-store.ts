import { serverEnv, type ServerEnv } from "./env";
import { localStore } from "./media-local";
import { r2Store } from "./r2";

// Where uploaded images live, decided by the environment (server/env.ts):
// - all four R2 variables set: Cloudflare R2 (server/r2.ts), in production and in development;
// - none set, outside production: the folder app/.media-local (server/media-local.ts);
// - none set in production, or only some set anywhere: no store. Uploads are refused and /media answers 404. A server's
//   own disk is no place for uploads in production (it is gone with the next deployment), and a partial R2 setup is a
//   mistake the folder would hide; the log names the missing variables (never their values), once per process.

/**
 * What a store hands back for a key: the bytes, the type they were stored with and the store's tag for them.
 * `get` is null when there is no such key and throws when the store cannot be reached.
 */
export type MediaObject = { body: ReadableStream | ArrayBuffer; contentType?: string | null; etag?: string | null };

export type MediaStore = {
  put(key: string, bytes: ArrayBuffer, contentType: string): Promise<void>;
  get(key: string): Promise<MediaObject | null>;
};

type R2Env = Pick<ServerEnv, "R2_ACCOUNT_ID" | "R2_ACCESS_KEY_ID" | "R2_SECRET_ACCESS_KEY" | "R2_BUCKET">;
const R2_VARIABLES = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;

// On globalThis like the database pool: `next dev` evaluates the module again on every hot reload.
const shared = globalThis as typeof globalThis & { __sassygameMediaNotes?: Set<string> };

/** The store to use, or null when there is none. The parameters are for tests. */
export function mediaStore(env: R2Env = serverEnv(), production = process.env.NODE_ENV === "production", localDir?: string): MediaStore | null {
  const missing = R2_VARIABLES.filter((name) => !env[name]);
  if (missing.length === 0) {
    return r2Store({ accountId: env.R2_ACCOUNT_ID!, accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY!, bucket: env.R2_BUCKET! });
  }
  if (missing.length < R2_VARIABLES.length) {
    const note = `[media] R2 is only partly configured, not set: ${missing.join(", ")}`;
    const noted = (shared.__sassygameMediaNotes ??= new Set());
    if (!noted.has(note)) {
      noted.add(note);
      console.error(note);
    }
    return null;
  }
  return production ? null : localStore(localDir);
}
