import Link from "next/link";
import { MONTH_RE, tallinnMonth } from "@/domain/admin/form";
import type { Report } from "@/domain/admin/reports";
import { withParams } from "@/components/admin/lists";
import { ui } from "@/components/admin/ui";
import { ReportTable } from "./report-table";

// "Müügiaruanne" under the creators list (docs/design/admin.md 6.9): month arrows, "Kõik kuud", the CSV, a total.

/** The month `by` months from `month` ("2026-01", -1 → "2025-12"). */
export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The month the report shows: "all", a valid month, or this month in Tallinn. */
export function reportMonth(raw: unknown, now = new Date()): { all: boolean; month: string } {
  const v = typeof raw === "string" ? raw : "";
  return { all: v === "all", month: MONTH_RE.test(v) ? v : tallinnMonth(now) };
}

const MONTHS = ["jaanuar", "veebruar", "märts", "aprill", "mai", "juuni", "juuli", "august", "september", "oktoober", "november", "detsember"];
const monthName = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

export function SalesReport({ report, all, month }: { report: Report; all: boolean; month: string }) {
  const href = (m: string) => `${withParams("/admin/creators", { month: m })}#aruanne`;
  const csv = `/admin/api/creator-report${all ? "" : `?month=${month}`}`;
  return (
    <section className={ui.section} id="aruanne">
      <div className={ui.sectionHead}>
        <h2>Müügiaruanne</h2>
        <a className="sg-btn sg-btn--ghost" href={csv}>
          Laadi alla Exceli jaoks
        </a>
      </div>
      <nav className={ui.monthNav} aria-label="Kuu">
        {all ? null : (
          <Link className={ui.iconBtn} href={href(shiftMonth(month, -1))} aria-label="Eelmine kuu" scroll={false}>
            ←
          </Link>
        )}
        <b>{all ? "Kõik kuud" : monthName(month)}</b>
        {all ? null : (
          <Link className={ui.iconBtn} href={href(shiftMonth(month, 1))} aria-label="Järgmine kuu" scroll={false}>
            →
          </Link>
        )}
        <Link className={ui.chipLink} href={href(all ? tallinnMonth(new Date()) : "all")} scroll={false}>
          {all ? "See kuu" : "Kõik kuud"}
        </Link>
      </nav>
      <ReportTable report={report} />
      <p className={ui.hint} style={{ marginTop: "0.6rem" }}>
        Ainult makstud tellimused, millel on looja (looja link või looja sooduskood); tagastatud ei lähe arvesse. Kuu on maksmise aeg Tallinna aja järgi.
        Vahendustasu = müük × looja praegune protsent, ümardatud sendini iga rea kaupa. Väljamaksed tehakse käsitsi.
      </p>
    </section>
  );
}
