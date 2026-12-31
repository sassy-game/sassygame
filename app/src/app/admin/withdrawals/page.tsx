import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { TextInput } from "@/components/admin/fields";
import { FilterChips, RowList, withParams } from "@/components/admin/lists";
import { RowDetail } from "@/components/admin/row-detail";
import { Badge, Empty, euro, OrderBadge, PageHead, ui, type Tone } from "@/components/admin/ui";
import { getDb } from "@/db/client";
import { fmtDate, fmtDateTime } from "@/domain/admin/form";
import { isWithdrawalView, listWithdrawals, moneyDue, withdrawalCounts, WITHDRAWALS_SHOWN, type WithdrawalView } from "@/domain/admin/withdrawals";
import type { RightKind, Withdrawal } from "@/domain/withdrawals";
import { formatPriceShort } from "@/lib/money";
import { markWithdrawalAction, saveWithdrawalNoteAction } from "../_actions/withdrawals";
import { adminPage } from "../_lib/guard";
import { orderName } from "../_lib/order-name";

export const metadata: Metadata = { title: "Taganemised" };

// Taganemised (docs/design/admin.md 6.14): who sent "Taganen lepingust", whether they still could, and until when the
// money must be back. A row opens in place with what they wrote, what the order says and what to do next.

const COLS = "116px minmax(110px, 1fr) minmax(150px, 1.4fr) 190px 124px 96px 40px";
const COLS_MID = "104px minmax(80px, 0.8fr) minmax(90px, 1fr) 164px 84px 44px";
const VIEWS: [WithdrawalView, string][] = [
  ["new", "Uued"],
  ["done", "Lahendatud"],
  ["all", "Kõik"],
];
const LANGUAGE: Record<string, string> = { et: "eesti keeles", en: "inglise keeles", ru: "vene keeles" };

/** "12.01": the year is in the open row. */
const shortDay = (d: Date | null) => (d ? fmtDate(d).split(".").slice(0, 2).join(".") : "");

function rightBadge(w: Pick<Withdrawal, "right" | "rightUntil">): [Tone, string] {
  const day = shortDay(w.rightUntil);
  const words: Record<RightKind, [Tone, string]> = {
    yes: ["ok", `Jah, kuni ${day}`],
    late: ["off", `Ei, aeg lõppes ${day}`],
    opened: ["off", "Ei, pakk avati kohe"],
    unpaid: ["off", "Ei, tellimus on maksmata"],
    refunded: ["info", "Raha on juba tagasi"],
    unknown: ["warn", "Tellimust ei leitud"],
  };
  return words[w.right];
}

/** What the owner does now, in her words. */
function nextStep(w: Withdrawal, due: Date | null): string {
  if (w.handledAt) return "See avaldus on lahendatud.";
  switch (w.right) {
    case "yes":
      return due
        ? `Tagasta raha hiljemalt ${fmtDate(due)} samal viisil, nagu ostja maksis. Siis ava tellimus ja vajuta „Märgi tagastatuks“: avaldus läheb ise lahendatute alla.`
        : "Raha on tagasi. Märgi avaldus lahendatuks.";
    case "unknown":
      return `Otsi ostu ostja e-posti järgi või küsi temalt tellimuse numbrit. Kui õigus on, peab raha olema tagasi hiljemalt ${fmtDate(due)}.`;
    case "refunded":
      return "Selle tellimuse raha oli juba tagasi. Märgi avaldus lahendatuks.";
    case "unpaid":
      return "Selle tellimuse eest raha ei tulnud. Kirjuta seda ostjale ja märgi avaldus lahendatuks.";
    default:
      return "Seadus raha tagastamist ei nõua. Kirjuta seda ostjale ja märgi avaldus lahendatuks.";
  }
}

export default async function WithdrawalsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/withdrawals"))) return null;
  const { view: asked } = await searchParams;
  const view = isWithdrawalView(asked) ? asked : "new";
  const db = getDb();
  const [{ rows, more }, counts] = await Promise.all([listWithdrawals(db, view), withdrawalCounts(db)]);
  const now = new Date();

  return (
    <>
      <PageHead title="Taganemised" lead="Ostjad, kes tahavad ostust loobuda. Vajuta reale, et näha avaldust ja tellimust. Raha tagastad ise." />

      <div className={ui.toolbar}>
        <FilterChips
          label="Olek"
          current={view}
          href={(v) => withParams("/admin/withdrawals", { view: v === "new" ? null : v })}
          chips={VIEWS.map(([value, label]) => ({ value, label, count: counts[value] }))}
        />
      </div>

      {rows.length ? (
        <RowList
          id="withdrawals"
          cols={COLS}
          colsMid={COLS_MID}
          head={
            <>
              <span>Saabus</span>
              <span>Nimi</span>
              <span>Tellimus</span>
              <span>Kas õigus on?</span>
              <span>Raha tagasi hiljemalt</span>
              <span data-wide>Olek</span>
              <span />
            </>
          }
        >
          {rows.map((row) => (
            <WithdrawalRow key={row.withdrawal.id} {...row} now={now} />
          ))}
        </RowList>
      ) : (
        <Empty>{counts.all === 0 ? "Keegi pole ostust taganenud. Uus avaldus ilmub siia kohe." : view === "new" ? "Uusi avaldusi pole. Vanemad on „Lahendatud“ all." : "Lahendatud avaldusi veel pole."}</Empty>
      )}
      {more ? <p className={ui.hint}>Siin on {WITHDRAWALS_SHOWN} avaldust. Kui märgid mõne lahendatuks, tulevad järgmised nähtavale.</p> : null}
    </>
  );
}

type Row = Awaited<ReturnType<typeof listWithdrawals>>["rows"][number];

function WithdrawalRow({ withdrawal: w, order, packTitle, card, present, letterLost, now }: Row & { now: Date }) {
  const [tone, right] = rightBadge(w);
  const due = moneyDue(w, order?.status ?? null);
  const done = w.handledAt !== null;
  const what = order ? (card ? `Kinkekaart ${formatPriceShort(card.amountCents, "et")}` : orderName(order.kind, packTitle)) : null;
  const orderHref = order ? `${withParams("/admin/orders", { q: order.reference })}#tellimus-${order.id}` : withParams("/admin/orders", { avaldus: w.id });
  const paidCents = order ? order.amountCents + order.giftCardCents : 0;
  return (
    <RowDetail
      id={`taganemine-${w.id}`}
      label={`${w.name}, ${order?.reference ?? "tellimust ei leitud"}`}
      sheet
      summary={
        <>
          <span data-detail className={ui.nowrap}>
            {fmtDateTime(w.createdAt)}
          </span>
          <span data-main className={`${ui.rowMain} ${ui.clip}`}>
            {w.name}
          </span>
          <span data-detail className={ui.clip}>
            {order ? `${order.reference}, ${what}` : `„${w.contract}“`}
          </span>
          <span data-tag>
            <Badge tone={tone}>{right}</Badge>
          </span>
          {due && !done ? (
            <span data-detail className={ui.nowrap}>
              <span className={ui.phoneOnly}>raha hiljemalt </span>
              {due < now ? <Badge tone="bad">{fmtDate(due)}</Badge> : fmtDate(due)}
            </span>
          ) : (
            <span className={ui.wideOnly}>{order?.status === "refunded" ? "tagastatud" : "–"}</span>
          )}
          <span data-wide>{done ? "Lahendatud" : "Uus"}</span>
        </>
      }
    >
      <div className={ui.stack}>
        <p>{nextStep(w, due)}</p>
        <div className={ui.rowFacts}>
          <dl className={ui.dl}>
            <dt>Kirjutas</dt>
            <dd>
              „{w.contract}“<span className={ui.rowNote}>{LANGUAGE[w.locale] ?? w.locale}</span>
            </dd>
            <dt>E-post</dt>
            <dd>
              {w.email}
              {order ? <span className={ui.rowNote}>{order.email === w.email ? "Sama mis tellimusel." : `Tellimusel on teine: ${order.email}. Kontrolli, et kirjutas ostja ise.`}</span> : null}
            </dd>
            <dt>Kinnituskiri</dt>
            <dd>{w.confirmedAt ? `saadetud ${fmtDateTime(w.confirmedAt)}` : letterLost ? "ei läinud mitmel katsel teele: kirjuta ostjale ise, et avaldus on käes" : "pole veel teele läinud, proovime hommikul uuesti"}</dd>
          </dl>
          <dl className={ui.dl}>
            <dt>Tellimus</dt>
            <dd>
              {order ? (
                <>
                  <Link className={ui.mono} href={orderHref}>
                    {order.reference}
                  </Link>{" "}
                  <OrderBadge status={order.status} />
                  <span className={ui.rowNote}>
                    {what}, {euro(paidCents)}
                    {order.giftCardCents ? `, sellest kinkekaardiga ${euro(order.giftCardCents)}` : ""}
                    {order.paidAt ? `, makstud ${fmtDateTime(order.paidAt)}` : ""}
                  </span>
                </>
              ) : (
                "ei leitud: sellist numbrit pole või ostja kirjutas oma sõnadega"
              )}
            </dd>
            {w.rightUntil ? (
              <>
                <dt>Taganeda sai kuni</dt>
                <dd>{fmtDate(w.rightUntil)}</dd>
              </>
            ) : null}
            {card ? (
              <>
                <dt>Kinkekaart</dt>
                <dd>
                  {euro(card.amountCents)}, sellest kasutatud {euro(card.amountCents - card.balanceCents)}
                </dd>
              </>
            ) : null}
            {present ? (
              <>
                <dt>Kingitus</dt>
                <dd>{present.openedAt ? `avatud ${fmtDateTime(present.openedAt)}` : "avamata"}</dd>
              </>
            ) : null}
          </dl>
        </div>

        <AdminForm autosave action={saveWithdrawalNoteAction.bind(null, w.id)}>
          <TextInput name="note" label="Märkus endale" maxLength={300} defaultValue={w.note} hint="Näed ainult sina." />
        </AdminForm>
      </div>

      <div className={ui.rowActions}>
        <Link className="sg-btn sg-btn--primary" href={orderHref}>
          {order ? "Ava tellimus" : "Otsi tellimust"}
        </Link>
        <ActionButton action={markWithdrawalAction.bind(null, w.id, !done)} variant="ghost">
          {done ? "Märgi uueks" : "Märgi lahendatuks"}
        </ActionButton>
      </div>
    </RowDetail>
  );
}
