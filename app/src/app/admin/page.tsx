import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { dashboard } from "@/domain/admin/dashboard";
import { fmtDateTime } from "@/domain/admin/form";
import { pick } from "@/i18n/field";
import { Empty, euro, OrderBadge, PageHead, ui } from "@/components/admin/ui";
import { adminPage } from "./_lib/guard";

// the layout's title template reaches only the pages below it, not this one next to it
export const metadata: Metadata = { title: { absolute: "Ülevaade · Haldus · SASSYGAME" } };

const MONTHS = ["jaanuar", "veebruar", "märts", "aprill", "mai", "juuni", "juuli", "august", "september", "oktoober", "november", "detsember"];

export default async function AdminHome() {
  if (!(await adminPage())) return null;
  const d = await dashboard(getDb());
  const monthName = `${MONTHS[Number(d.month.slice(5)) - 1]} ${d.month.slice(0, 4)}`;
  return (
    <>
      <PageHead title="Ülevaade">
        <Link className="sg-btn sg-btn--ghost" href="/admin/packs/new">
          + Uus pakk
        </Link>
        <Link className="sg-btn sg-btn--ghost" href="/admin/creators/report">
          Loojate aruanne
        </Link>
      </PageHead>

      <div className={ui.stats}>
        <Link href="/admin/packs?status=published" className={ui.stat} style={{ textDecoration: "none" }}>
          <span>Avaldatud pakke</span>
          <strong>{d.publishedPacks}</strong>
        </Link>
        <Link href="/admin/users" className={ui.stat} style={{ textDecoration: "none" }}>
          <span>Kasutajaid</span>
          <strong>{d.users}</strong>
        </Link>
        <Link href="/admin/orders?status=paid" className={ui.stat} style={{ textDecoration: "none" }}>
          <span>Makstud tellimusi ({monthName})</span>
          <strong>{d.paidOrders}</strong>
        </Link>
        <div className={ui.stat}>
          <span>Müük ({monthName})</span>
          <strong>{euro(d.revenueCents)}</strong>
        </div>
      </div>

      <section className={ui.section}>
        <div className={ui.sectionHead}>
          <h2>Viimased tellimused</h2>
          <Link href="/admin/orders" className={ui.small}>
            Kõik tellimused →
          </Link>
        </div>
        {d.latest.length ? (
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th>Aeg</th>
                  <th>Viide</th>
                  <th>E-post</th>
                  <th>Pakk</th>
                  <th className={ui.num}>Summa</th>
                  <th>Olek</th>
                </tr>
              </thead>
              <tbody>
                {d.latest.map(({ order, packTitle }) => (
                  <tr key={order.id}>
                    <td className={ui.nowrap}>{fmtDateTime(order.createdAt)}</td>
                    <td className={ui.mono}>
                      <Link href={`/admin/orders?q=${encodeURIComponent(order.reference)}#tellimus-${order.id}`}>{order.reference}</Link>
                    </td>
                    <td className={ui.clip}>{order.email}</td>
                    <td className={ui.clip}>{pick(packTitle, "et")}</td>
                    <td className={ui.num}>{euro(order.amountCents)}</td>
                    <td>
                      <OrderBadge status={order.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className={ui.tableWrap}>
            <Empty>Tellimusi veel pole.</Empty>
          </div>
        )}
      </section>
    </>
  );
}
