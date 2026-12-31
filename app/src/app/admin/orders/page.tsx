import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDate, fmtDateTime } from "@/domain/admin/form";
import { loadBundleSettings } from "@/domain/bundle";
import { isShortOrder } from "@/domain/orders";
import { presentState, type Present } from "@/domain/presents";
import { listOrders, ORDER_STATUS_LABEL, orderFilterSchema, orderStatusCounts, type Order, type OrderStatus } from "@/domain/admin/orders";
import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { CopyButton } from "@/components/admin/copy-text";
import { TextInput } from "@/components/admin/fields";
import { FilterChips, RowList, withParams } from "@/components/admin/lists";
import { RowDetail } from "@/components/admin/row-detail";
import { ServerSearch } from "@/components/admin/server-search";
import { Badge, Email, Empty, euro, OrderBadge, PageHead, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { serverEnv } from "@/server/env";
import { localeOf } from "@/server/mails/send";
import { resendPresentAction, savePresentReceiverAction } from "../_actions/gift-cards";
import { checkOrderAction, grantOrderAction, refundOrderAction } from "../_actions/sales";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Tellimused" };

// Tellimused (docs/design/admin.md 6.10): status chips with counts, a search the server answers, a row opens in place
// with everything about the order and the two things that can be done to it. 50 rows a page.

const COLS = "112px minmax(76px, 0.7fr) minmax(140px, 1.5fr) minmax(100px, 1fr) 104px minmax(90px, 0.9fr) 116px 40px";
// a middle-sized screen leaves out Viide and "Kood · looja" (they are in the open row)
const COLS_MID = "104px minmax(130px, 1.5fr) minmax(90px, 1fr) 96px 108px 40px";
const PROVIDER: Record<string, string> = { montonio: "Montonio", mock: "testmakse", free: "tasuta koodiga", gift_card: "kinkekaart" };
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
  const filter = orderFilterSchema.parse({ status: sp.status, q: typeof sp.q === "string" ? sp.q : undefined, page: sp.page, account: sp.konto, statement: sp.avaldus });
  // one person's orders, from their account or their withdrawal
  const one = filter.account || filter.statement;
  const db = getDb();
  const [{ rows, more, page }, counts, bundle] = await Promise.all([listOrders(db, filter), orderStatusCounts(db), loadBundleSettings(db)]);
  const bundleName = pick(bundle.title, "et") || "Kolm maailma";
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const href = (over: { status?: string | null; page?: number }) =>
    withParams("/admin/orders", { status: over.status === undefined ? filter.status : over.status, q: filter.q, konto: filter.account, avaldus: filter.statement, page: over.page && over.page > 1 ? over.page : null });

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

      {one ? (
        <p className="sg-note">
          Näed ainult ühe inimese tellimusi. <Link href="/admin/orders">Näita kõiki</Link>
        </p>
      ) : null}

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
          {one && !filter.q && !filter.status ? (
            "Selle inimese tellimusi ei leitud."
          ) : filter.q || filter.status ? (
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

/** What was bought: the order's pack, a bundle's three ("Kolm maailma: A, B, C"), either as a present, or a gift card. */
const boughtLabel = ({ order, packs }: Pick<Row, "order" | "packs">, bundleName: string | null) =>
  order.kind === "gift_card"
    ? "Kinkekaart"
    : `${order.kind === "present" ? "Kingitus: " : ""}${bundleName ? `${bundleName}: ${packs.map((p) => pick(p.title, "et")).join(", ")}` : pick(packs[0]?.title, "et")}`;

function OrderRow({ order, packs, bundle, bundleName, creatorName, owner, owned, bought, used, present, openedBy, unopened, alsoPaid, letterLost }: Row & { bundleName: string }) {
  const refundBlocked = noRefund(order.status);
  const gift = order.kind === "gift_card";
  // the packs are the receiver's, so nothing here is about the buyer's account
  const isPresent = order.kind === "present";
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
            <Email>{order.email}</Email>
          </span>
          <span data-detail className={ui.clip}>
            {boughtLabel({ order, packs }, bundle ? bundleName : null)}
          </span>
          <span data-detail className={ui.num}>
            {euro(order.amountCents)}
            {order.discountCents ? <span className={ui.rowSub}>−{euro(order.discountCents)}</span> : null}
            {order.giftCardCents ? <span className={ui.rowSub}>kaardiga {euro(order.giftCardCents)}</span> : null}
          </span>
          <span data-wide className={`${ui.small} ${ui.clip}`}>
            <CodeAndCreator order={order} creatorName={creatorName} />
          </span>
          <span data-tag>
            <OrderBadge status={order.status} />
            {unopened ? <span className={ui.rowSub}>pakk andmata</span> : alsoPaid.length ? <span className={ui.rowSub}>topeltmakse</span> : null}
          </span>
        </>
      }
    >
      {unopened ? (
        <p className="sg-note">
          Kinkekaardi raha oli makse saabumise ajaks kulunud, seepärast pakki ei avatud. Tagasta {euro(order.amountCents)}
          {owned ? ": pakk on ostjal juba teise ostuga." : " või anna pakk käsitsi."}
        </p>
      ) : null}
      {alsoPaid.length ? (
        <p className="sg-note">
          Sama pakk on makstud ka tellimusega{" "}
          {alsoPaid.map((r, i) => (
            <span key={r}>
              {i ? ", " : null}
              <Link href={withParams("/admin/orders", { q: r })}>{r}</Link>
            </span>
          ))}
          . Tagasta üks neist: pakk jääb teise tellimusega kontole alles.
        </p>
      ) : null}
      <div className={ui.rowFacts}>
        <dl className={ui.dl}>
          <dt>Viide</dt>
          <dd className={ui.mono}>{order.reference}</dd>
          <dt>Konto</dt>
          <dd>{owner ? <Link href={`/admin/users?konto=${owner.id}#konto-${owner.id}`}>{owner.email}</Link> : <span className={ui.muted}>kontot pole (kustutatud või loomata)</span>}</dd>
          <dt>{gift ? "Kinkekaart" : bundle ? bundleName : "Pakk"}</dt>
          <dd>
            {bought && !isPresent ? (
              <>
                {bought.activatedAt ? <CardLink {...bought} /> : <span className={ui.muted}>kaart ootab makset</span>}, saaja {bought.recipientEmail}
              </>
            ) : gift ? (
              "–"
            ) : null}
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
          {order.giftCardCents ? (
            <>
              <dt>Kinkekaardiga</dt>
              <dd>
                −{euro(order.giftCardCents)}
                {used ? (
                  <>
                    {" "}
                    (<CardLink {...used} />)
                  </>
                ) : null}
              </dd>
            </>
          ) : null}
          <dt>Makstud summa</dt>
          <dd style={{ fontWeight: 700 }}>{euro(order.amountCents)}</dd>
        </dl>
        <dl className={ui.dl}>
          <dt>Looja</dt>
          <dd>{creatorName && order.creatorId ? <Link href={`/admin/creators#looja-${order.creatorId}`}>{creatorName}</Link> : "–"}</dd>
          <dt>Makseviis</dt>
          <dd>
            {PROVIDER[order.provider] ?? order.provider}
            {order.providerOrderId ? <span className={`${ui.mono} ${ui.faint}`}> · {order.providerOrderId}</span> : null}
          </dd>
          <dt>Loodud</dt>
          <dd>{fmtDateTime(order.createdAt)}</dd>
          <dt>Makstud</dt>
          <dd>{fmtDateTime(order.paidAt)}</dd>
          <dt>Keel</dt>
          <dd>{order.locale.toUpperCase()}</dd>
          {gift || isPresent ? null : (
            <>
              <dt>{bundle ? "Pakid kontol" : "Pakk kontol"}</dt>
              <dd>{owner ? owned ? <Badge tone="ok">Jah, {SOURCE[owned] ?? owned}</Badge> : <Badge tone="off">Ei</Badge> : "–"}</dd>
            </>
          )}
        </dl>
      </div>
      {present ? <PresentPart present={present} openedBy={openedBy} card={bought} paid={order.status === "paid"} letterLost={letterLost} /> : null}
      <div className={ui.rowActions}>
        {order.status === "pending" && order.providerOrderId ? (
          <div className={ui.actionGroup}>
            <ActionButton action={checkOrderAction.bind(null, order.id)} variant="ghost">
              Kontrolli makset
            </ActionButton>
            <span className={ui.rowNote}>Küsib Montoniolt, kas raha tuli.</span>
          </div>
        ) : null}
        <div className={ui.actionGroup}>
          <ActionButton
            action={refundOrderAction.bind(null, order.id)}
            variant="danger"
            disabled={!!refundBlocked}
            confirm={`Märkida ${order.reference} tagastatuks?`}
            confirmBody={refundBody(order, bundle, bought, !!present?.openedAt, alsoPaid)}
          >
            Märgi tagastatuks
          </ActionButton>
          {refundBlocked ? <span className={ui.rowNote}>{refundBlocked}</span> : null}
        </div>
        {gift || isPresent ? null : (
          <div className={ui.actionGroup}>
            <ActionButton action={grantOrderAction.bind(null, order.id)} variant="ghost" disabled={!!grantBlocked}>
              {bundle ? "Anna pakid käsitsi" : "Anna pakk käsitsi"}
            </ActionButton>
            {grantBlocked ? <span className={ui.rowNote}>{grantBlocked}</span> : null}
          </div>
        )}
        <p className={`${ui.hint} ${ui.rowActionsHint}`}>
          {gift
            ? "Raha tagastad käsitsi Montonios. Siin märgid tellimuse tagastatuks ja kinkekaart lakkab kehtimast."
            : isPresent
              ? "Raha tagastad käsitsi Montonios. Siin märgid tellimuse tagastatuks ja kingitus lakkab kehtimast."
              : "Raha tagastad käsitsi Montonios. Siin märgid tellimuse tagastatuks ja pakk kaob kontolt. „Anna pakk käsitsi“ ei muuda tellimuse olekut."}
        </p>
      </div>
    </RowDetail>
  );
}

/** Where the present's letter is. */
function presentLetterLine(p: Present, lost: boolean, now: Date) {
  if (p.sentAt) return `saadetud ${fmtDateTime(p.sentAt)}`;
  if (!p.recipientEmail) return "kirja ei saadeta, ostja annab lingi ise edasi";
  if (p.openedAt) return "ei saadetud, kingitus avati enne lingiga";
  if (p.voidedAt) return "ei saadetud";
  if (p.sendAt && p.sendAt > now) return `läheb teele ${fmtDate(p.sendAt)} hommikul`;
  if (lost) return "ei läinud mitmel katsel teele: kontrolli aadressi ja saada kiri uuesti";
  return "pole veel teele läinud, proovime hommikul uuesti";
}

/** A present in its order: from whom, whether it has been opened, its letter and its link. */
function PresentPart({ present, openedBy, card, paid, letterLost }: { present: Present; openedBy: Row["openedBy"]; card: Row["bought"]; paid: boolean; letterLost: boolean }) {
  const now = new Date();
  const state = presentState(present, now);
  const waits = paid && state === "ready";
  return (
    <>
      <h3 className={ui.rowHeading}>Kingitus</h3>
      <div className={ui.rowFacts}>
        <dl className={ui.dl}>
          <dt>Kellelt</dt>
          <dd>{present.senderName}</dd>
          <dt>Sõnum</dt>
          <dd style={{ whiteSpace: "pre-line" }}>{present.message ?? "–"}</dd>
          {waits ? null : (
            <>
              <dt>Saaja e-post</dt>
              <dd>{present.recipientEmail ?? "–"}</dd>
            </>
          )}
        </dl>
        <dl className={ui.dl}>
          <dt>Olek</dt>
          <dd>
            {present.openedAt ? (
              <>
                avatud {fmtDateTime(present.openedAt)}
                {openedBy ? (
                  <>
                    , <Link href={`/admin/users?konto=${openedBy.id}#konto-${openedBy.id}`}>{openedBy.email}</Link>
                  </>
                ) : (
                  ", konto on kustutatud"
                )}
              </>
            ) : state === "voided" ? (
              "tühistatud"
            ) : !present.activatedAt ? (
              "ootab makset"
            ) : state === "expired" ? (
              "aeg sai läbi, keegi ei avanud"
            ) : (
              `ootab avamist kuni ${fmtDate(present.expiresAt)}`
            )}
          </dd>
          {card ? (
            <>
              <dt>Kinkekaart asemele</dt>
              <dd>
                <CardLink {...card} />, {euro(card.amountCents)}
                <span className={ui.rowNote}>Selle eest, mis saajal juba olemas oli.</span>
              </dd>
            </>
          ) : null}
          {present.activatedAt ? (
            <>
              <dt>Kiri saajale</dt>
              <dd>{presentLetterLine(present, letterLost, now)}</dd>
            </>
          ) : null}
        </dl>
      </div>
      {waits ? (
        <>
          <h3 className={ui.rowHeading}>{present.recipientEmail ? "Paranda" : "Saada kirjaga"}</h3>
          <AdminForm autosave action={savePresentReceiverAction.bind(null, present.id)}>
            <TextInput
              saveOnBlur
              name="recipientEmail"
              type="email"
              inputMode="email"
              label="Saaja e-post"
              maxLength={254}
              defaultValue={present.recipientEmail}
              hint={
                present.sentAt
                  ? "Kui aadressis oli viga: paranda see ja saada kiri uuesti. Kingitus saab siis uue lingi ja vana enam ei tööta, ka ostja käes olev. Ostja leiab uue oma kontolt, selle ostu alt."
                  : present.recipientEmail
                    ? "Kui aadressis oli viga: paranda see enne, kui kiri läheb."
                    : "Ostja lubas lingi ise edasi anda. Kui kirjutad siia aadressi, saad saajale kirja saata."
              }
            />
          </AdminForm>
          <div className={ui.rowActions}>
            <CopyButton value={serverEnv().SITE_URL + routes.present(localeOf(present.locale), present.token)} label="Kopeeri kingituse link" />
            <ActionButton
              action={resendPresentAction.bind(null, present.id)}
              variant="ghost"
              disabled={!present.recipientEmail}
              confirm="Saata kiri saajale?"
              confirmBody={`Kiri koos lingiga läheb kohe aadressile ${present.recipientEmail}.`}
              confirmLabel="Saada"
            >
              {present.sentAt ? "Saada kiri uuesti" : "Saada kiri kohe"}
            </ActionButton>
          </div>
        </>
      ) : null}
    </>
  );
}

const CardLink = ({ id, code }: { id: string; code: string }) => (
  <Link className={ui.mono} href={`/admin/gift-cards?card=${id}#kinkekaart-${id}`}>
    {code}
  </Link>
);

/** What marking the order refunded does, said before it is done. */
function refundBody(order: Order, bundle: boolean, bought: Row["bought"], opened: boolean, alsoPaid: string[]) {
  const money = order.amountCents ? ` ${euro(order.amountCents)} tagastad käsitsi Montonios.` : "";
  const spent = bought ? bought.amountCents - bought.balanceCents : 0;
  if (order.kind === "present") {
    if (!opened) return `Kingituse link lakkab töötamast.${money}`;
    return `Saajalt võetakse ära kõik, mis ta kingitusest sai.${spent ? ` Kinkekaardist, mille ta sai, on juba kasutatud ${euro(spent)}.` : ""}${money}`;
  }
  if (order.kind === "gift_card") {
    return `Kinkekaart lakkab kehtimast.${spent ? ` Sellest on juba kasutatud ${euro(spent)}.` : ""}${money}`;
  }
  if (isShortOrder(order)) return `Selle ostuga pakki ei avatud.${money}`;
  const card = order.giftCardCents ? ` ${euro(order.giftCardCents)} läheb kinkekaardile tagasi.` : "";
  if (alsoPaid.length) return `Sama pakk on makstud ka tellimusega ${alsoPaid.join(", ")} ja jääb kontole alles.${bundle ? " Komplekti teised pakid võetakse ära." : ""}${card}${money}`;
  return `${bundle ? "Kõik kolm ostuga saadud pakki võetakse" : "Ostuga saadud pakk võetakse"} kontolt ära.${card}${money}`;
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
