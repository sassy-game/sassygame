import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { fmtDateTime } from "@/domain/admin/form";
import { getOrder } from "@/domain/admin/orders";
import { ActionButton } from "@/components/admin/admin-form";
import { Badge, euro, OrderBadge, PageHead, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { grantOrderAction, refundOrderAction } from "../../_actions/sales";
import { adminPage } from "../../_lib/guard";

export const metadata: Metadata = { title: "Tellimus" };

const SOURCE: Record<string, string> = { purchase: "ost", free: "tasuta", admin: "haldaja andis" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/orders/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const row = await getOrder(getDb(), id);
  if (!row) notFound();
  const { order, owner, entitlement } = row;
  return (
    <>
      <PageHead title={order.reference} crumb={{ href: "/admin/orders", label: "Tellimused" }} badge={<OrderBadge status={order.status} />} />
      <div className={ui.grid2}>
        <div className="sg-panel">
          <dl className={ui.dl}>
            <dt>E-post</dt>
            <dd>{order.email}</dd>
            <dt>Konto</dt>
            <dd>{owner ? <Link href={`/admin/users/${owner.id}`}>{owner.email}</Link> : <span className={ui.muted}>kontot pole (kustutatud või loomata)</span>}</dd>
            <dt>Pakk</dt>
            <dd>{pick(row.packTitle, "et")}</dd>
            <dt>Hind</dt>
            <dd>{euro(order.priceCents)}</dd>
            <dt>Soodustus</dt>
            <dd>
              {order.discountCents ? `−${euro(order.discountCents)}` : "–"}
              {order.discountCode ? <span className={ui.mono}> ({order.discountCode})</span> : null}
            </dd>
            <dt>Makstud summa</dt>
            <dd style={{ fontWeight: 700 }}>{euro(order.amountCents)}</dd>
            <dt>Looja</dt>
            <dd>{row.creatorName && order.creatorId ? <Link href={`/admin/creators/${order.creatorId}`}>{row.creatorName}</Link> : "–"}</dd>
            <dt>Makseviis</dt>
            <dd>
              {order.provider}
              {order.providerOrderId ? <span className={`${ui.mono} ${ui.faint}`}> · {order.providerOrderId}</span> : null}
            </dd>
            <dt>Loodud</dt>
            <dd>{fmtDateTime(order.createdAt)}</dd>
            <dt>Makstud</dt>
            <dd>{fmtDateTime(order.paidAt)}</dd>
            <dt>Muudetud</dt>
            <dd>{fmtDateTime(order.updatedAt)}</dd>
            <dt>Keel</dt>
            <dd>{order.locale.toUpperCase()}</dd>
          </dl>
        </div>
        <div className="sg-panel">
          <h2>Pakk kontol</h2>
          <p>
            {entitlement ? (
              <Badge tone="ok">Omab ({SOURCE[entitlement.source] ?? entitlement.source})</Badge>
            ) : (
              <Badge tone="off">Ei oma</Badge>
            )}
          </p>
          <div className={ui.stack}>
            {order.status === "paid" ? (
              <div>
                <ActionButton
                  action={refundOrderAction.bind(null, order.id)}
                  variant="danger"
                  confirm={`Märkida ${order.reference} tagastatuks?`}
                  confirmBody="Ostuga saadud pakk võetakse kontolt ära. Raha tagastad käsitsi Montonios."
                >
                  Märgi tagastatuks
                </ActionButton>
                <p className={ui.hint} style={{ marginTop: "0.35rem" }}>
                  Raha tagastad Montonios. See nupp märgib tellimuse tagastatuks ja võtab ostuga saadud paki ära; käsitsi antud pakk jääb.
                </p>
              </div>
            ) : null}
            {!entitlement ? (
              <div>
                <ActionButton action={grantOrderAction.bind(null, order.id)} variant="ghost" disabled={!owner}>
                  Anna pakk käsitsi
                </ActionButton>
                <p className={ui.hint} style={{ marginTop: "0.35rem" }}>
                  {owner
                    ? "Näiteks kui makse tuli, aga tellimus jäi ootele. Tellimuse olek ei muutu ega lähe müügi alla."
                    : "Pakki saab anda, kui selle e-postiga konto on olemas."}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
