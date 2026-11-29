import { AwsV4Signer } from "aws4fetch";
import type { MediaStore } from "./media-store";

// Cloudflare R2 through its S3-compatible API: requests signed with AWS Signature V4 (region "auto", service "s3") to
// https://<account id>.r2.cloudflarestorage.com/<bucket>/<key>. Only aws4fetch's signer is used: its AwsClient.fetch()
// retries up to 10 times with growing pauses, far longer than a request may take here, so one attempt is made.

export type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

/** R2 answered with a status that is not an answer (403 for a bad token, 5xx). Never carries the address or the key. */
export class R2Error extends Error {
  constructor(
    readonly op: "put" | "get",
    readonly status: number,
  ) {
    super(`R2 ${op} answered ${status}`);
    this.name = "R2Error";
  }
}

const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** How long R2 has to start answering; a body already streaming on to the visitor is not cut off by it. */
const ANSWER_TIMEOUT_MS = 10_000;

/** Derived signing keys (one per secret, day, region and service), kept across requests; emptied when it grows. */
const signingKeys = new Map<string, ArrayBuffer>();
const MAX_SIGNING_KEYS = 8;

/** Lets go of a body nobody reads. Not awaited: cancelling one branch of a tee can wait for the other forever. */
function discard(res: Response): void {
  res.body?.cancel().catch(() => {});
}

/** The media store on R2. `fetchImpl` is for tests (a fake that records the signed request). */
export function r2Store(config: R2Config, fetchImpl: typeof fetch = (input, init) => fetch(input, init)): MediaStore {
  const urlOf = (key: string) =>
    `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

  // The signed request goes to fetch as an address plus an init with a signal, never as a Request object: in a route
  // handler fetch is Next.js's, which deduplicates a GET without a signal and hands out one branch of a tee, and the
  // other branch would then hold the answer back.
  async function send(key: string, init: { method: "GET" | "PUT"; headers?: Record<string, string>; body?: ArrayBuffer }): Promise<Response> {
    if (signingKeys.size > MAX_SIGNING_KEYS) signingKeys.clear();
    const signer = new AwsV4Signer({
      ...init,
      url: urlOf(key),
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      service: "s3",
      region: "auto",
      cache: signingKeys,
    });
    const signed = await signer.sign();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ANSWER_TIMEOUT_MS);
    try {
      return await fetchImpl(signed.url.toString(), { method: signed.method, headers: signed.headers, body: signed.body, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async put(key, bytes, contentType) {
      // With the body's hash the signature covers the bytes, and R2 refuses an upload whose bytes do not match.
      const sha256 = hex(await crypto.subtle.digest("SHA-256", bytes));
      const res = await send(key, { method: "PUT", body: bytes, headers: { "content-type": contentType, "x-amz-content-sha256": sha256 } });
      discard(res);
      if (!res.ok) throw new R2Error("put", res.status);
    },

    async get(key) {
      const res = await send(key, { method: "GET" });
      if (res.ok) return { body: res.body ?? new ArrayBuffer(0), contentType: res.headers.get("content-type"), etag: res.headers.get("etag") };
      discard(res);
      if (res.status === 404) return null;
      throw new R2Error("get", res.status);
    },
  };
}
