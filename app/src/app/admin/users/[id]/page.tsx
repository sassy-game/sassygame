import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { fmtDateTime } from "@/domain/admin/form";
import { packOptions } from "@/domain/admin/packs";
import { getUserDetail } from "@/domain/admin/users";
import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { SelectInput, TextInput } from "@/components/admin/fields";
import { Badge, Empty, euro, OrderBadge, PageHead, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { deleteUserAction, grantUserPackAction, revokeUserPackAction } from "../../_actions/sales";
import { adminPage } from "../../_lib/guard";

export const metadata: Metadata = { title: "Kasutaja" };

const SOURCE: Record<string, [string, "ok" | "info" | "off"]> = { purchase: ["ost", "ok"], free: ["tasuta", "off"], admin: ["haldaja andis", "info"] };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await adminPage(`/admin/users/${id}`);
  if (!me) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [detail, packs] = await Promise.all([getUserDetail(db, id), packOptions(db)]);
  if (!detail) notFound();
  const { user, owned, orders } = detail;
  const ownedIds = new Set(owned.map((o) => o.entitlement.packId));
  const grantable = packs.filter((p) => !ownedIds.has(p.id));

  return (
    <>
      <PageHead title={user.email} crumb={{ href: "/admin/users", label: "Kasutajad" }} />
      <div className={ui.grid2}>
        <div className="sg-panel">
          <dl className={ui.dl}>
            <dt>Nimi</dt>
            <dd>{user.name ?? "–"}</dd>
            <dt>Keel</dt>
            <dd>{user.locale.toUpperCase()}</dd>
            <dt>Konto loodud</dt>
            <dd>{fmtDateTime(user.createdAt)}</dd>
            <dt>Viimati nähtud</dt>
            <dd>{fmtDateTime(user.lastSeenAt)}</dd>
            <dt>18+ kinnitatud</dt>
            <dd>{fmtDateTime(user.ageConfirmedAt)}</dd>
            <dt>Tingimused</dt>
            <dd>{user.termsAcceptedAt ? `versioon ${user.termsVersion ?? "?"}, ${fmtDateTime(user.termsAcceptedAt)}` : "–"}</dd>
          </dl>
        </div>
        <div className="sg-panel">
          <h2>Anna pakk</h2>
          {grantable.length ? (
            <AdminForm action={grantUserPackAction.bind(null, user.id)} submitLabel="Anna pakk" inlineBar reset>
              <SelectInput
                name="packId"
                label="Pakk"
                options={[{ value: "", label: "– vali –" }, ...grantable.map((p) => ({ value: p.id, label: `${pick(p.title, "et") || p.slug}${p.status === "published" ? "" : ` (${p.status === "draft" ? "mustand" : "arhiivis"})`}` }))]}
              />
            </AdminForm>
          ) : (
            <p className={ui.muted}>Kõik pakid on juba olemas.</p>
          )}
          <p className={ui.hint}>Antud pakk on kontol allikaga „haldaja andis“ ega lähe müügi alla.</p>
        </div>
      </div>

      <section className={ui.section}>
        <h2>Pakid ({owned.length})</h2>
        <div className={ui.tableWrap}>
          {owned.length ? (
            <table className={ui.table}>
              <thead>
                <tr>
                  <th>Pakk</th>
                  <th>Allikas</th>
                  <th>Alates</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {owned.map(({ entitlement, packTitle, packSlug }) => {
                  const [label, tone] = SOURCE[entitlement.source] ?? [entitlement.source, "off"];
                  return (
                    <tr key={entitlement.packId}>
                      <td>
                        <Link href={`/admin/packs/${entitlement.packId}`}>{pick(packTitle, "et") || packSlug}</Link>
                      </td>
                      <td>
                        <Badge tone={tone}>{label}</Badge>
                      </td>
                      <td className={ui.nowrap}>{fmtDateTime(entitlement.createdAt)}</td>
                      <td className={ui.num}>
                        <ActionButton
                          action={revokeUserPackAction.bind(null, user.id, entitlement.packId)}
                          variant="ghost"
                          confirm={`Võtta pakk „${pick(packTitle, "et")}“ sellelt kontolt ära?`}
                        >
                          Võta ära
                        </ActionButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty>Pakke pole.</Empty>
          )}
        </div>
      </section>

      <section className={ui.section}>
        <h2>Tellimused ({orders.length})</h2>
        <div className={ui.tableWrap}>
          {orders.length ? (
            <table className={ui.table}>
              <thead>
                <tr>
                  <th>Aeg</th>
                  <th>Viide</th>
                  <th>Pakk</th>
                  <th className={ui.num}>Summa</th>
                  <th>Olek</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(({ order, packTitle }) => (
                  <tr key={order.id}>
                    <td className={ui.nowrap}>{fmtDateTime(order.createdAt)}</td>
                    <td className={ui.mono}>
                      <Link href={`/admin/orders/${order.id}`}>{order.reference}</Link>
                    </td>
                    <td>{pick(packTitle, "et")}</td>
                    <td className={ui.num}>{euro(order.amountCents)}</td>
                    <td>
                      <OrderBadge status={order.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Tellimusi pole.</Empty>
          )}
        </div>
      </section>

      <section className={ui.section}>
        <details className={`${ui.details} ${ui.danger}`}>
          <summary>Kustuta konto</summary>
          <div>
            {me.id === user.id ? (
              <p className={ui.muted}>See on sinu enda konto: seda ei saa siit kustutada.</p>
            ) : (
              <>
                <p className={ui.muted}>
                  Kustutab konto, sisselogimised, pakid, lemmikud ja mängimise ajaloo. Seda ei saa tagasi võtta. Tellimused jäävad raamatupidamise jaoks alles koos
                  e-posti aadressiga.
                </p>
                <AdminForm action={deleteUserAction.bind(null, user.id)} submitLabel="Kustuta konto jäädavalt" inlineBar>
                  <TextInput name="confirmEmail" label={`Kinnitamiseks kirjuta e-post: ${user.email}`} autoComplete="off" />
                </AdminForm>
              </>
            )}
          </div>
        </details>
      </section>
    </>
  );
}
