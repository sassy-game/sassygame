import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { getDb } from "@/db/client";
import { fmtDate, fmtDateTime } from "@/domain/admin/form";
import { packOptions } from "@/domain/admin/packs";
import { searchUsers, usersDetails, type User } from "@/domain/admin/users";
import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { SelectInput } from "@/components/admin/fields";
import { RowList, withParams } from "@/components/admin/lists";
import { RowDetail } from "@/components/admin/row-detail";
import { ServerSearch } from "@/components/admin/server-search";
import { Badge, Email, Empty, euro, OrderBadge, PageHead, ui, type Tone } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { deleteUserAction, grantUserPackAction, revokeUserPackAction } from "../_actions/sales";
import { adminPage } from "../_lib/guard";
import { orderName } from "../_lib/order-name";

export const metadata: Metadata = { title: "Kasutajad" };

// Kasutajad (docs/design/admin.md 6.11): a search the server answers; without one, the 50 accounts seen last. A row
// opens in place with the account's details, its packs (give one, take one away), its orders and "Kustuta konto".

const COLS = "minmax(180px, 2fr) 104px 128px 56px 72px 40px";
const SOURCE: Record<string, [string, Tone]> = { purchase: ["ostetud", "ok"], free: ["tasuta", "off"], admin: ["haldaja andis", "info"] };
const ORDERS_SHOWN = 10;

type Pack = Awaited<ReturnType<typeof packOptions>>[number];
type Detail = Awaited<ReturnType<typeof usersDetails>> extends Map<string, infer D> ? D : never;

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await adminPage("/admin/users");
  if (!me) return null;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 200) : "";
  // a link to one account names its id: an e-mail never stands in an address
  const only = q ? undefined : z.uuid().safeParse(sp.konto).data;
  const db = getDb();
  const [rows, packs] = await Promise.all([searchUsers(db, q || undefined, 50, only), packOptions(db)]);
  const details = await usersDetails(
    db,
    rows.map((r) => r.user.id),
  );

  return (
    <>
      <PageHead title="Kasutajad" lead="Kõik kontod. Otsi e-posti järgi ja vajuta kontole, et anda pakk või konto kustutada." />
      {sp.deleted === "1" ? <p className="sg-note">Konto kustutati. Tellimused jäid alles koos e-postiga.</p> : null}

      <div className={ui.toolbar}>
        <ServerSearch label="Otsi e-posti järgi" placeholder="Otsi e-posti järgi" value={q} />
      </div>
      <p className={ui.hint} style={{ margin: "0 0 0.5rem" }}>
        {only ? (
          <>
            Üks konto. <Link href="/admin/users">Näita kõiki</Link>
          </>
        ) : q ? (
          `Leitud ${rows.length}${rows.length === 50 ? "+ (näitan 50)" : ""}.`
        ) : (
          "50 kontot, mida nähti viimati."
        )}
      </p>

      {rows.length ? (
        <RowList
          id="users"
          cols={COLS}
          head={
            <>
              <span>E-post</span>
              <span>Konto loodud</span>
              <span>Viimati nähtud</span>
              <span>Keel</span>
              <span className={ui.num}>Pakke</span>
              <span />
            </>
          }
        >
          {rows.map(({ user, owned }) => (
            <RowDetail
              key={user.id}
              id={`konto-${user.id}`}
              label={`Konto ${user.email}`}
              sheet
              summary={
                <>
                  <span data-main className={`${ui.rowMain} ${ui.clip}`}>
                    <Email>{user.email}</Email>
                  </span>
                  <span className={`${ui.small} ${ui.nowrap}`}>{fmtDate(user.createdAt)}</span>
                  <span data-detail className={`${ui.small} ${ui.nowrap}`}>
                    {user.lastSeenAt ? fmtDateTime(user.lastSeenAt) : <span className={ui.faint}>–</span>}
                  </span>
                  <span className={ui.small}>{user.locale.toUpperCase()}</span>
                  <span data-detail className={ui.num} data-label="pakki">
                    {owned}
                  </span>
                </>
              }
            >
              <UserDetail user={user} detail={details.get(user.id) ?? { owned: [], orders: [] }} packs={packs} self={me.id === user.id} />
            </RowDetail>
          ))}
        </RowList>
      ) : (
        <Empty>
          {q ? (
            <>
              Kontot ei leitud: „{q}“. <Link href="/admin/users">Tühista otsing</Link>
            </>
          ) : (
            "Kontosid veel pole."
          )}
        </Empty>
      )}
    </>
  );
}

function UserDetail({ user, detail, packs, self }: { user: User; detail: Detail; packs: Pack[]; self: boolean }) {
  const { owned, orders } = detail;
  const ownedIds = new Set(owned.map((o) => o.entitlement.packId));
  const grantable = packs.filter((p) => !ownedIds.has(p.id));
  return (
    <>
      <div className={ui.rowFacts}>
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
        <div>
          {grantable.length ? (
            <AdminForm action={grantUserPackAction.bind(null, user.id)} submitLabel="Anna pakk" inlineBar reset>
              <SelectInput
                name="packId"
                label="Anna pakk"
                options={[
                  { value: "", label: "– vali pakk –" },
                  ...grantable.map((p) => ({
                    value: p.id,
                    label: `${pick(p.title, "et") || p.slug}${p.status === "published" ? "" : ` (${p.status === "draft" ? "mustand" : "arhiivis"})`}`,
                  })),
                ]}
              />
            </AdminForm>
          ) : (
            <p className={ui.muted}>Kõik pakid on juba kontol.</p>
          )}
          <p className={ui.hint}>Antud pakk on kontol allikaga „haldaja andis“ ega lähe müügi alla.</p>
        </div>
      </div>

      <h3 className={ui.rowHeading}>Pakid ({owned.length})</h3>
      {owned.length ? (
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <tbody>
              {owned.map(({ entitlement, packTitle, packSlug, presentId }) => {
                const [label, tone]: [string, Tone] = presentId ? ["kingitus", "ok"] : (SOURCE[entitlement.source] ?? [entitlement.source, "off"]);
                const title = pick(packTitle, "et") || packSlug;
                return (
                  <tr key={entitlement.packId}>
                    <td data-main>
                      <Link href={`/admin/packs/${entitlement.packId}`}>{title}</Link>
                    </td>
                    <td>
                      <Badge tone={tone}>{label}</Badge>
                    </td>
                    <td className={`${ui.nowrap} ${ui.small}`} data-label="alates">
                      {fmtDateTime(entitlement.createdAt)}
                    </td>
                    <td className={ui.num}>
                      <ActionButton action={revokeUserPackAction.bind(null, user.id, entitlement.packId)} variant="ghost" confirm={`Võtta „${title}“ sellelt kontolt ära?`}>
                        Võta ära
                      </ActionButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={ui.muted}>Pakke pole.</p>
      )}

      <h3 className={ui.rowHeading}>Tellimused ({orders.length})</h3>
      {orders.length ? (
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <tbody>
              {orders.slice(0, ORDERS_SHOWN).map(({ order, packTitle }) => (
                <tr key={order.id}>
                  <td className={`${ui.nowrap} ${ui.small}`}>{fmtDateTime(order.createdAt)}</td>
                  <td className={ui.mono} data-main>
                    <Link href={`${withParams("/admin/orders", { q: order.reference })}#tellimus-${order.id}`}>{order.reference}</Link>
                  </td>
                  <td>{orderName(order.kind, packTitle)}</td>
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
        <p className={ui.muted}>Tellimusi pole.</p>
      )}
      <p className={ui.small} style={{ marginTop: "0.5rem" }}>
        <Link href={withParams("/admin/orders", { q: user.email })}>Kõik selle e-postiga tellimused</Link>
      </p>

      <div className={ui.rowActions}>
        <ActionButton
          action={deleteUserAction.bind(null, user.id)}
          variant="danger"
          disabled={self}
          confirm={`Kustutada konto ${user.email}?`}
          confirmBody="Konto, sisselogimised, pakid, lemmikud ja mängimise ajalugu kaovad jäädavalt. Tellimused jäävad raamatupidamise jaoks alles koos e-postiga."
          confirmLabel="Kustuta konto jäädavalt"
          typed={{ name: "confirmEmail", label: `Kinnitamiseks kirjuta e-post: ${user.email}`, value: user.email }}
        >
          Kustuta konto
        </ActionButton>
        {self ? <span className={ui.rowNote}>See on sinu enda konto: seda ei saa siit kustutada.</span> : null}
      </div>
    </>
  );
}
