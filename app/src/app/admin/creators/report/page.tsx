import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { MONTH_RE, tallinnMonth } from "@/domain/admin/form";
import { creatorSalesReport } from "@/domain/admin/reports";
import { PageHead, ui } from "@/components/admin/ui";
import { adminPage } from "../../_lib/guard";
import { ReportTable } from "../report-table";

export const metadata: Metadata = { title: "Loojate müügiaruanne" };

/** The month before `month` ("2026-01" → "2025-12"). */
function shift(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function ReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/creators/report"))) return null;
  const sp = await searchParams;
  const raw = typeof sp.month === "string" ? sp.month : "";
  const all = raw === "all";
  const month = MONTH_RE.test(raw) ? raw : tallinnMonth(new Date());
  const report = await creatorSalesReport(getDb(), { month: all ? null : month });
  const csv = `/admin/api/creator-report${all ? "" : `?month=${month}`}`;

  return (
    <>
      <PageHead title="Loojate müügiaruanne" crumb={{ href: "/admin/creators", label: "Loojad" }}>
        <a className="sg-btn sg-btn--primary" href={csv}>
          Laadi alla CSV
        </a>
      </PageHead>

      <form className={ui.filters} method="get">
        {!all ? (
          <Link className="sg-btn sg-btn--ghost" href={`?month=${shift(month, -1)}`} aria-label="Eelmine kuu">
            ←
          </Link>
        ) : null}
        <div className="sg-field" style={{ marginBottom: 0 }}>
          <label htmlFor="r-month">Kuu</label>
          <input id="r-month" type="month" name="month" className="sg-input" defaultValue={all ? "" : month} />
        </div>
        {!all ? (
          <Link className="sg-btn sg-btn--ghost" href={`?month=${shift(month, 1)}`} aria-label="Järgmine kuu">
            →
          </Link>
        ) : null}
        <button type="submit" className="sg-btn sg-btn--ghost">
          Näita
        </button>
        <Link className={ui.chipLink} href="?month=all" aria-current={all ? "true" : undefined}>
          Kõik kuud
        </Link>
      </form>

      <ReportTable report={report} />
      <p className={ui.hint} style={{ marginTop: "0.6rem" }}>
        Ainult makstud tellimused, millel on looja (looja link või looja sooduskood). Müük on ostja makstud summa. Kuu on maksmise aeg Tallinna aja järgi.
        Vahendustasu = müük × looja praegune protsent, ümardatud sendini iga rea kaupa; „Kokku“ liidab read. Väljamaksed tehakse käsitsi.
      </p>
    </>
  );
}
