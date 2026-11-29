import { z } from "zod";
import { getDb } from "@/db/client";
import { MONTH_RE } from "@/domain/admin/form";
import { creatorSalesReport, reportCsv } from "@/domain/admin/reports";
import { logFailure } from "@/server/log";
import { adminOrStatus } from "../../_lib/guard";

export const dynamic = "force-dynamic";

const query = z.object({
  month: z.string().regex(MONTH_RE).optional().catch(undefined),
  creator: z.uuid().optional().catch(undefined),
});

/**
 * GET /admin/api/creator-report?month=2026-11&creator=<id> — the creators' sales report as CSV for Excel (admins only).
 * Without `month`: every month. Reading only, so no origin check; the answer is never cached.
 */
export async function GET(request: Request): Promise<Response> {
  const admin = await adminOrStatus();
  if (admin === 401 || admin === 403) return new Response("Forbidden", { status: admin, headers: { "cache-control": "no-store" } });
  const params = new URL(request.url).searchParams;
  const { month, creator } = query.parse({ month: params.get("month") ?? undefined, creator: params.get("creator") ?? undefined });
  try {
    const report = await creatorSalesReport(getDb(), { month, creatorId: creator });
    const name = `sassygame-loojad-${month ?? "koik"}.csv`;
    return new Response(reportCsv(report), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    logFailure("[admin] creator report failed", e);
    return new Response("Server error", { status: 500, headers: { "cache-control": "no-store" } });
  }
}
