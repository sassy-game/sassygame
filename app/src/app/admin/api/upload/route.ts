import { logFailure, logNote } from "@/server/log";
import { MAX_MEDIA_BYTES, NoMediaStoreError, putMedia, UploadError, type UploadReason } from "@/server/media";
import { mediaUrl } from "@/server/media-url";
import { sameOrigin } from "@/server/origin";
import { adminOrStatus } from "../../_lib/guard";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const json = (body: unknown, status: number) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const STATUS: Record<UploadReason, number> = { type: 415, size: 413, empty: 400, content: 415 };
/** Room for the multipart boundary and headers around the file. */
const ENVELOPE = 64 * 1024;

/**
 * POST /admin/api/upload — one image as multipart field `file` (admins only, same origin only).
 * 201 { ok, key, url } (key covers/<uuid>.<ext>); 400/413/415 { ok: false, error: missing | type | size | empty | content };
 * 401/403 signed out / not an admin; 503 { error: "storage" } without an image store; 500 { error: "server" }.
 */
export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ ok: false, error: "origin" }, 403);
  const admin = await adminOrStatus();
  if (admin === 401) return json({ ok: false, error: "session" }, 401);
  if (admin === 403) return json({ ok: false, error: "forbidden" }, 403);

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_MEDIA_BYTES + ENVELOPE) return json({ ok: false, error: "size" }, 413);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ ok: false, error: "missing" }, 400);
  try {
    const key = await putMedia(file);
    return json({ ok: true, key, url: mediaUrl(key) }, 201);
  } catch (e) {
    if (e instanceof UploadError) return json({ ok: false, error: e.reason }, STATUS[e.reason]);
    if (e instanceof NoMediaStoreError) {
      logNote("[admin] upload refused: no image store (production needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET)");
      return json({ ok: false, error: "storage" }, 503);
    }
    logFailure("[admin] upload failed", e);
    return json({ ok: false, error: "server" }, 500);
  }
}
