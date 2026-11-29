import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDateTime } from "@/domain/admin/form";
import { listOrders, ORDER_STATUS_LABEL, orderFilterSchema, orderStatusCounts, type OrderStatus } from "@/domain/admin/orders";
import { Empty, euro, OrderBadge, PageHead, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Tellimused" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/orders"))) return null;
  const sp = await searchParams;
  const filter = orderFilterSchema.parse({ status: sp.status, q: typeof sp.q === "string" ? sp.q : undefined, page: sp.page });
  const db = getDb();
  const [{ rows, more, page }, counts] = await Promise.all([listOrders(db, filter), orderStatusCounts(db)]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const href = (over: { status?: OrderStatus | null; page?: number }) => {
    const p = new URLSearchParams();
    const status = over.status === null ? undefined : (over.status ?? filter.status);
    if (status) p.set("status", status);
    if (filter.q) p.set("q", filter.q);
    if (over.page && over.page > 1) p.set("page", String(over.page));
    const s = p.toString();
    return s ? `/admin/orders?${s}` : "/admin/orders";
  };

  return (
    <>
      <PageHead title="Tellimused" />
      <div className={ui.chips}>
        <Link className={ui.chipLink} href={href({ status: null })} aria-current={!filter.status ? "true" : undefined}>
          Kõik <b>{total}</b>
        </Link>
        {(Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((s) => (
          <Link key={s} className={ui.chipLink} href={href({ status: s })} aria-current={filter.status === s ? "true" : undefined}>
            {ORDER_STATUS_LABEL[s]} <b>{counts[s]}</b>
          </Link>
        ))}
      </div>
      <form className={ui.filters} method="get" role="search">
        {filter.status ? <input type="hidden" name="status" value={filter.status} /> : null}
        <div className={`sg-field ${ui.grow}`} style={{ marginBottom: 0 }}>
          <label htmlFor="o-q">Otsi e-posti või viite järgi</label>
          <input id="o-q" name="q" type="search" className="sg-input" defaultValue={filter.q ?? ""} placeholder="nimi@näide.ee või SG-1042" />
        </div>
        <button className="sg-btn sg-btn--ghost" type="submit">
          Otsi
        </button>
        {filter.q ? (
          <Link className={ui.small} href={href({})}>
            Tühista otsing
          </Link>
        ) : null}
      </form>

      <div className={ui.tableWrap}>
        {rows.length ? (
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Aeg</th>
                <th>Viide</th>
                <th>E-post</th>
                <th>Pakk</th>
                <th className={ui.num}>Summa</th>
                <th>Kood / looja</th>
                <th>Olek</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ order, packTitle, creatorName }) => (
                <tr key={order.id}>
                  <td className={ui.nowrap}>{fmtDateTime(order.createdAt)}</td>
                  <td className={ui.mono}>
                    <Link href={`/admin/orders/${order.id}`}>{order.reference}</Link>
                  </td>
                  <td className={ui.clip}>{order.email}</td>
                  <td className={ui.clip}>{pick(packTitle, "et")}</td>
                  <td className={ui.num}>
                    {euro(order.amountCents)}
                    {order.discountCents ? <div className={`${ui.small} ${ui.faint}`}>−{euro(order.discountCents)}</div> : null}
                  </td>
                  <td className={ui.small}>
                    {order.discountCode ? <span className={ui.mono}>{order.discountCode}</span> : null}
                    {order.discountCode && creatorName ? " · " : null}
                    {creatorName ?? (order.discountCode ? null : <span className={ui.faint}>–</span>)}
                  </td>
                  <td>
                    <OrderBadge status={order.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>{filter.q || filter.status ? "Selle valikuga tellimusi pole." : "Tellimusi veel pole."}</Empty>
        )}
      </div>
      {page > 1 || more ? (
        <div className={ui.pager}>
          {page > 1 ? (
            <Link className="sg-btn sg-btn--ghost" href={href({ page: page - 1 })}>
              ← Uuemad
            </Link>
          ) : null}
          <span className={ui.muted}>Leht {page}</span>
          {more ? (
            <Link className="sg-btn sg-btn--ghost" href={href({ page: page + 1 })}>
              Vanemad →
            </Link>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
