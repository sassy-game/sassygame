import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { localStore } from "@/server/media-local";
import { mediaStore, type MediaStore } from "@/server/media-store";
import { MAX_MEDIA_BYTES, mediaUrl, NoMediaStoreError, putMedia, serveMedia, UploadError } from "@/server/media";
import { r2Store } from "@/server/r2";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13];
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 16];
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];

const file = (bytes: number[], type: string, size?: number) => {
  const data = new Uint8Array(size ?? bytes.length);
  data.set(bytes);
  return new File([data], "photo.bin", { type });
};

let dir: string;
let store: MediaStore;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "sg-media-"));
  store = localStore(dir);
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("putMedia", () => {
  test("stores JPEG, PNG and WebP under a random covers/ key and serves them back", async () => {
    for (const [bytes, type, ext] of [
      [JPEG, "image/jpeg", "jpg"],
      [PNG, "image/png", "png"],
      [WEBP, "image/webp", "webp"],
    ] as const) {
      const key = await putMedia(file([...bytes], type), store);
      expect(key).toMatch(new RegExp(`^covers/[0-9a-f-]{36}\\.${ext}$`));
      expect(mediaUrl(key)).toBe(`/media/${key}`);
      const res = await serveMedia(store, key);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe(type);
      expect(res.headers.get("cache-control")).toContain("immutable");
      expect(new Uint8Array(await res.arrayBuffer()).slice(0, 3)).toEqual(new Uint8Array(bytes.slice(0, 3)));
    }
  });

  test("refuses other types, empty files, files over 5 MB and bytes that are not the declared type", async () => {
    const reason = (p: Promise<unknown>) => p.then(() => "stored", (e: unknown) => (e instanceof UploadError ? e.reason : String(e)));
    expect(await reason(putMedia(file([0x3c, 0x73, 0x76, 0x67], "image/svg+xml"), store))).toBe("type");
    expect(await reason(putMedia(new File([], "x.png", { type: "image/png" }), store))).toBe("empty");
    expect(await reason(putMedia(file(PNG, "image/png", MAX_MEDIA_BYTES + 1), store))).toBe("size");
    expect(await reason(putMedia(file(PNG, "image/jpeg"), store))).toBe("content");
    expect(await reason(putMedia(file([0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x41, 0x56, 0x49, 0x20], "image/webp"), store))).toBe("content");
    await expect(putMedia(file(PNG, "image/png"), null)).rejects.toBeInstanceOf(NoMediaStoreError);
  });

  test("/media serves only keys putMedia makes; mediaUrl refuses anything else", async () => {
    expect((await serveMedia(store, "../secret.png")).status).toBe(404);
    expect((await serveMedia(store, "covers/00000000-0000-4000-8000-000000000000.png")).status).toBe(404);
    expect((await serveMedia(null, "covers/00000000-0000-4000-8000-000000000000.png")).status).toBe(404);
    expect(mediaUrl("https://evil.example/x.png")).toBe("");
    expect(mediaUrl(null)).toBe("");
  });
});

describe("which store", () => {
  test("R2 with all four variables, the folder in development, none in production or when partly set", () => {
    const r2 = { R2_ACCOUNT_ID: "acc", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET: "bucket" };
    expect(mediaStore(r2, true)).not.toBeNull();
    expect(mediaStore({}, false, dir)).not.toBeNull();
    expect(mediaStore({}, true)).toBeNull();
    expect(mediaStore({ R2_BUCKET: "bucket" }, false, dir)).toBeNull();
  });

  test("R2 requests are signed for the bucket address and carry the body's hash", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fake: typeof fetch = async (input, init) => {
      seen.push({ url: String(input), init: init ?? {} });
      return new Response(null, { status: 200 });
    };
    const r2 = r2Store({ accountId: "acc", accessKeyId: "AKID", secretAccessKey: "secret", bucket: "media" }, fake);
    await r2.put("covers/x.png", new Uint8Array(PNG).buffer, "image/png");
    expect(seen[0].url).toBe("https://acc.r2.cloudflarestorage.com/media/covers/x.png");
    const headers = new Headers(seen[0].init.headers);
    expect(headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=AKID\/\d{8}\/auto\/s3\/aws4_request/);
    expect(headers.get("x-amz-content-sha256")).toMatch(/^[0-9a-f]{64}$/);
  });
});
