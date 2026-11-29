import { logFailure } from "@/server/log";
import { serveMedia } from "@/server/media";
import { mediaStore } from "@/server/media-store";

export const dynamic = "force-dynamic";
// R2 has 10 s to start answering (server/r2.ts); nothing else should hold a request longer than this.
export const maxDuration = 30;

/**
 * GET /media/covers/<uuid>.<jpg|png|webp>: an uploaded image (public: the site shows them), from R2 or, under `next dev`,
 * the local folder. Any other path is 404, as is every path in production without the R2 variables.
 */
export async function GET(_request: Request, ctx: { params: Promise<{ key: string[] }> }): Promise<Response> {
  const { key } = await ctx.params;
  try {
    return await serveMedia(mediaStore(), key.join("/"));
  } catch (e) {
    logFailure("[media] read failed", e);
    return new Response("Server error", { status: 500, headers: { "cache-control": "no-store" } });
  }
}
