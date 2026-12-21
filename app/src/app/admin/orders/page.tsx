import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDateTime } from "@/domain/admin/form";
import { loadBundleSettings } from "@/domain/bundle";
import { listOrders, ORDER_STATUS_LABEL, orderFilterSchema, orderStatusCounts, type Order, type OrderStatus } from "@/domain/admin/orders";
import { ActionButton } from "@/components/admin/admin-form";
import { FilterChips, RowList, withParams } from "@/components/admin/lists";
import { RowDetail } from "@/components/admin/row-detail";
import { ServerSearch } from "@/components/admin/server-search";
import { Badge, Empty, euro, OrderBadge, PageHead, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { grantOrderAction, refundOrderAction } from "../_actions/sales";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Tellimused" };

// Tellimused (docs/design/admin.md 6.10): status chips with counts, a search the server answers, a row opens in place
// with everything about the order and the two things that can be done to it. 50 rows a page.

const COLS = "112px minmax(76px, 0.7fr) minmax(140px, 1.5fr) minmax(100px, 1fr) 84px minmax(90px, 0.9fr) 116px 40px";
// a middle-sized screen leaves out Viide and "Kood · looja" (they are in the open row)
const COLS_MID = "104px minmax(130px, 1.5fr) minmax(90px, 1fr) 80px 112px 40px";
const SOURCE: Record<string, string> = { purchase: "ostetud", free: "tasuta", admin: "haldaja andis" };

/** Why "Märgi tagastatuks" does not apply, or null when it does. */
function noRefund(status: OrderStatus) {
  if (status === "paid") return null;
  if (status === "refunded") return "Juba tagastatud.";
  if (status === "pending") return "Makse on veel ootel.";
  return "Makset ei tulnud.";
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/orders"))) return null;
  const sp = await searchParams;
  const filter = orderFilterSchema.parse({ status: sp.status, q: typeof sp.q === "string" ? sp.q : undefined, page: sp.page });
  const db = getDb();
  const [{ rows, more, page }, counts, bundle] = await Promise.all([listOrders(db, filter), orderStatusCounts(db), loadBundleSettings(db)]);
  const bundleName = pick(bundle.title, "et") || "Kolm maailma";
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const href = (over: { status?: string | null; page?: number }) =>
    withParams("/admin/orders", { status: over.status === undefined ? filter.status : over.status, q: filter.q, page: over.page && over.page > 1 ? over.page : null });

  return (
    <>
      <PageHead title="Tellimused" lead="Kõik ostud. Vajuta tellimusele, et näha selle sisu, anda pakk käsitsi või raha tagastada." />

      <div className={ui.toolbar}>
        <FilterChips
          label="Olek"
          current={filter.status ?? null}
          href={(v) => href({ status: v })}
          chips={[{ value: null, label: "Kõik", count: total }, ...(Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s], count: counts[s] }))]}
        />
        <ServerSearch label="Otsi e-posti või viite järgi" placeholder="E-post või viide (SG-1042)" value={filter.q ?? ""} />
      </div>

      {rows.length ? (
        <RowList
          id="orders"
          cols={COLS}
          colsMid={COLS_MID}
          head={
            <>
              <span>Aeg</span>
              <span data-wide>Viide</span>
              <span>E-post</span>
              <span>Pakk</span>
              <span className={ui.num}>Summa</span>
              <span data-wide>Kood · looja</span>
              <span>Olek</span>
              <span />
            </>
          }
        >
          {rows.map((row) => (
            <OrderRow key={row.order.id} {...row} bundleName={bundleName} />
          ))}
        </RowList>
      ) : (
        <Empty>
          {filter.q || filter.status ? (
            <>
              Tellimusi ei leitud: {[filter.q ? `„${filter.q}“` : null, filter.status ? `olek „${ORDER_STATUS_LABEL[filter.status]}“` : null].filter(Boolean).join(", ")}.{" "}
              <Link href="/admin/orders">Tühista otsing ja filter</Link>
            </>
          ) : (
            "Tellimusi veel pole. Esimene ost ilmub siia kohe."
          )}
        </Empty>
      )}

      {page > 1 || more ? (
        <nav className={ui.pager} aria-label="Lehed">
          {page > 1 ? (
            <Link className="sg-btn sg-btn--ghost" href={href({ page: page - 1 })}>
              Uuemad
            </Link>
          ) : null}
          <span className={ui.muted}>Leht {page}</span>
          {more ? (
            <Link className="sg-btn sg-btn--ghost" href={href({ page: page + 1 })}>
              Vanemad
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}

type Row = Awaited<ReturnType<typeof listOrders>>["rows"][number];

/** The order's pack, or a bundle's three ("Kolm maailma: A, B, C"). */
const packsLabel = (packs: Row["packs"], bundleName: string | null) =>
  bundleName ? `${bundleName}: ${packs.map((p) => pick(p.title, "et")).join(", ")}` : pick(packs[0]?.title, "et");

function OrderRow({ order, packs, bundle, bundleName, creatorName, owner, owned }: Row & { bundleName: string }) {
  const refundBlocked = noRefund(order.status);
  const grantBlocked = owned ? (bundle ? "Pakid on juba kontol." : "Pakk on juba kontol.") : owner ? null : "Selle e-postiga kontot pole.";
  return (
    <RowDetail
      id={`tellimus-${order.id}`}
      label={`Tellimus ${order.reference}`}
      sheet
      summary={
        <>
          <span data-detail className={`${ui.small} ${ui.nowrap}`}>
            {fmtDateTime(order.createdAt)}
          </span>
          <span data-wide className={`${ui.mono} ${ui.small}`}>
            {order.reference}
          </span>
          <span data-main className={`${ui.rowMain} ${ui.clip}`}>
            {order.email}
          </span>
          <span data-detail className={ui.clip}>
            {packsLabel(packs, bundle ? bundleName : null)}
          </span>
          <span data-detail className={ui.num}>
            {euro(order.amountCents)}
            {order.discountCents ? <span className={ui.rowSub}>−{euro(order.discountCents)}</span> : null}
          </span>
          <span data-wide className={`${ui.small} ${ui.clip}`}>
            <CodeAndCreator order={order} creatorName={creatorName} />
          </span>
          <span data-tag>
            <OrderBadge status={order.status} />
          </span>
        </>
      }
    >
      <div className={ui.rowFacts}>
        <dl className={ui.dl}>
          <dt>Viide</dt>
          <dd className={ui.mono}>{order.reference}</dd>
          <dt>Konto</dt>
          <dd>{owner ? <Link href={`${withParams("/admin/users", { q: owner.email })}#konto-${owner.id}`}>{owner.email}</Link> : <span className={ui.muted}>kontot pole (kustutatud või loomata)</span>}</dd>
          <dt>{bundle ? bundleName : "Pakk"}</dt>
          <dd>
            {packs.map((p, i) => (
              <span key={p.id}>
                {i ? ", " : null}
                <Link href={`/admin/packs/${p.id}`}>{pick(p.title, "et")}</Link>
              </span>
            ))}
          </dd>
          <dt>Hind</dt>
          <dd>{euro(order.priceCents)}</dd>
          <dt>Soodustus</dt>
          <dd>
            {order.discountCents ? `−${euro(order.discountCents)}` : "–"}
            {order.discountCode ? <span className={ui.mono}> ({order.discountCode})</span> : null}
          </dd>
          <dt>Makstud summa</dt>
          <dd style={{ fontWeight: 700 }}>{euro(order.amountCents)}</dd>
        </dl>
        <dl className={ui.dl}>
          <dt>Looja</dt>
          <dd>{creatorName && order.creatorId ? <Link href={`/admin/creators#looja-${order.creatorId}`}>{creatorName}</Link> : "–"}</dd>
          <dt>Makseviis</dt>
          <dd>
            {order.provider}
            {order.providerOrderId ? <span className={`${ui.mono} ${ui.faint}`}> · {order.providerOrderId}</span> : null}
          </dd>
          <dt>Loodud</dt>
          <dd>{fmtDateTime(order.createdAt)}</dd>
          <dt>Makstud</dt>
          <dd>{fmtDateTime(order.paidAt)}</dd>
          <dt>Keel</dt>
          <dd>{order.locale.toUpperCase()}</dd>
          <dt>{bundle ? "Pakid kontol" : "Pakk kontol"}</dt>
          <dd>{owner ? owned ? <Badge tone="ok">Jah, {SOURCE[owned] ?? owned}</Badge> : <Badge tone="off">Ei</Badge> : "–"}</dd>
        </dl>
      </div>
      <div className={ui.rowActions}>
        <div className={ui.actionGroup}>
          <ActionButton
            action={refundOrderAction.bind(null, order.id)}
            variant="danger"
            disabled={!!refundBlocked}
            confirm={`Märkida ${order.reference} tagastatuks?`}
            confirmBody={bundle ? "Kõik kolm ostuga saadud pakki võetakse kontolt ära. Raha tagastad käsitsi Montonios." : "Ostuga saadud pakk võetakse kontolt ära. Raha tagastad käsitsi Montonios."}
          >
            Märgi tagastatuks
          </ActionButton>
          {refundBlocked ? <span className={ui.rowNote}>{refundBlocked}</span> : null}
        </div>
        <div className={ui.actionGroup}>
          <ActionButton action={grantOrderAction.bind(null, order.id)} variant="ghost" disabled={!!grantBlocked}>
            {bundle ? "Anna pakid käsitsi" : "Anna pakk käsitsi"}
          </ActionButton>
          {grantBlocked ? <span className={ui.rowNote}>{grantBlocked}</span> : null}
        </div>
        <p className={`${ui.hint} ${ui.rowActionsHint}`}>
          Raha tagastad käsitsi Montonios. Siin märgid tellimuse tagastatuks ja pakk kaob kontolt. „Anna pakk käsitsi“ ei muuda tellimuse olekut.
        </p>
      </div>
    </RowDetail>
  );
}

function CodeAndCreator({ order, creatorName }: { order: Order; creatorName: string | null }) {
  if (!order.discountCode && !creatorName) return <span className={ui.faint}>–</span>;
  return (
    <>
      {order.discountCode ? <span className={ui.mono}>{order.discountCode}</span> : null}
      {order.discountCode && creatorName ? " · " : null}
      {creatorName}
    </>
  );
}
