import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { composeFeedback, FEEDBACK_LIMIT_BYTES, readFeedback } from "@/server/design-feedback";
import { takeSlot } from "@/server/kv";
import { clientIp } from "@/server/ratelimit";
import { sendTelegram, telegramConfigured } from "@/server/telegram";

// The comment button on the design review pages (/design). GET says whether sending is set up (no secrets);
// POST passes one comment on to Telegram. Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID; like every page and API
// it sits behind the staging gate.

const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: HEADERS });

export async function GET() {
  return answer({ ok: true, configured: telegramConfigured() });
}

export async function POST(request: NextRequest) {
  // Only the site's own pages may post here.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host;
  const origin = request.headers.get("origin");
  if (origin) {
    let from = "";
    try {
      from = new URL(origin).host;
    } catch {
      from = "";
    }
    if (from !== host) return answer({ ok: false, error: "origin" }, 403);
  }
  if (Number(request.headers.get("content-length") ?? 0) > FEEDBACK_LIMIT_BYTES) return answer({ ok: false, error: "size" }, 413);

  const read = readFeedback(await request.text());
  if (!read.ok) return answer({ ok: false, error: read.error }, read.error === "size" ? 413 : 400);
  // The hidden field only robots fill in: say thank you and drop it.
  if (read.robot) return answer({ ok: true });

  try {
    if (!(await takeSlot(getDb(), `rl:design-feedback:${clientIp(request.headers)}`, 30, 600))) return answer({ ok: false, error: "rate" }, 429);
  } catch {
    // No database: the comment still goes through.
  }

  const sent = await sendTelegram(composeFeedback(read.body, host), "design-feedback");
  if (sent === "not_configured") return answer({ ok: false, error: "not_configured" }, 503);
  if (sent === "failed") return answer({ ok: false, error: "telegram" }, 502);
  return answer({ ok: true });
}
