import Link from "next/link";
import { Empty, euro, ui } from "@/components/admin/ui";
import type { Report } from "@/domain/admin/reports";

/** The sales report: one row per creator and month, and the total row. */
export function ReportTable({ report, showCreator = true }: { report: Report; showCreator?: boolean }) {
  if (!report.rows.length) {
    return (
      <div className={ui.tableWrap}>
        <Empty>Selle valikuga makstud tellimusi pole.</Empty>
      </div>
    );
  }
  return (
    <div className={ui.tableWrap}>
      <table className={ui.table}>
        <thead>
          <tr>
            <th>Kuu</th>
            {showCreator ? <th>Looja</th> : null}
            <th className={ui.num}>Tellimusi</th>
            <th className={ui.num}>Müük</th>
            <th className={ui.num}>Vahendustasu %</th>
            <th className={ui.num}>Maksta</th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((r) => (
            <tr key={`${r.month}-${r.creatorId}`}>
              <td className={ui.nowrap} data-main>
                {r.month}
              </td>
              {showCreator ? (
                <td>
                  <Link href={`/admin/creators#looja-${r.creatorId}`}>{r.creatorName}</Link>
                </td>
              ) : null}
              <td className={ui.num} data-label="Tellimusi">
                {r.orders}
              </td>
              <td className={ui.num} data-label="Müük">
                {euro(r.revenueCents)}
              </td>
              <td className={ui.num} data-label="Tasu %">
                {r.commissionPercent}%
              </td>
              <td className={ui.num} data-label="Maksta">
                {euro(r.commissionCents)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Kokku</td>
            {showCreator ? <td /> : null}
            <td className={ui.num} data-label="Tellimusi">
              {report.totals.orders}
            </td>
            <td className={ui.num} data-label="Müük">
              {euro(report.totals.revenueCents)}
            </td>
            <td />
            <td className={ui.num} data-label="Maksta">
              {euro(report.totals.commissionCents)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
