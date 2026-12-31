import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { CopyButton } from "@/components/admin/copy-text";
import { TextInput } from "@/components/admin/fields";
import { Icon } from "@/components/admin/icons";
import { RowList, withParams } from "@/components/admin/lists";
import { RowDetail } from "@/components/admin/row-detail";
import { ServerSearch } from "@/components/admin/server-search";
import { BarAction } from "@/components/admin/shell";
import { Badge, Empty, euro, PageHead, ui, type Tone } from "@/components/admin/ui";
import { getDb } from "@/db/client";
import { fmtDate, fmtDateTime } from "@/domain/admin/form";
import { GIFT_STATE_LABEL, giftState, GIFTS_SHOWN, listGiftCards, type GiftState } from "@/domain/admin/gift-cards";
import { GIFT_AMOUNTS_MAX, loadGiftSettings, type GiftCard } from "@/domain/gift-cards";
import { formatPriceShort } from "@/lib/money";
import { resendGiftCardAction, saveGiftCardAction, stopGiftCardAction } from "../_actions/gift-cards";
import { adminPage } from "../_lib/guard";
import { GiftAmounts } from "./amounts";
import styles from "./gift-cards.module.css";

export const metadata: Metadata = { title: "Kinkekaardid" };

// Kinkekaardid (docs/design/admin.md 6.13): every card sold or given, a row opens in place with where it came from, what
// it paid for and its letter; under the list, the amounts the store sells.

const TONE: Record<GiftState, Tone> = { live: "ok", used: "off", expired: "off", void: "bad" };
const COLS = "minmax(180px, 2fr) 84px 96px 120px 120px 40px";
const COLS_MID = "minmax(140px, 1fr) 68px 84px 108px 88px 40px";

/** Where the card's letter is. */
function letterLine(card: GiftCard, lost: boolean, now: Date) {
  if (card.sentAt) return `saadetud ${fmtDateTime(card.sentAt)}`;
  if (card.voidedAt) return "ei saadetud";
  if (card.sendAt && card.sendAt > now) return `läheb teele ${fmtDate(card.sendAt)} hommikul`;
  if (lost) return "ei läinud mitmel katsel teele: kontrolli aadressi ja saada kiri uuesti";
  return "pole veel teele läinud, proovime hommikul uuesti";
}

export default async function GiftCardsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/gift-cards"))) return null;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 200) : "";
  // one card, opened from an order or the search
  const one = z.uuid().safeParse(sp.card).data;
  const db = getDb();
  const [{ rows, more }, shop] = await Promise.all([one ? listGiftCards(db, undefined, one) : listGiftCards(db, q || undefined), loadGiftSettings(db)]);
  const now = new Date();

  return (
    <>
      <PageHead title="Kinkekaardid" lead="Kõik müüdud ja kingitud kaardid. Vajuta kaardile, et näha, millal seda kasutati, või saata kiri uuesti.">
        <Link className={`sg-btn sg-btn--primary ${ui.wideOnly}`} href="/admin/gift-cards/new">
          + Kingi kaart
        </Link>
        <BarAction>
          <Link className={ui.barPlus} href="/admin/gift-cards/new" aria-label="Kingi kaart" title="Kingi kaart">
            <Icon name="plus" size={22} />
          </Link>
        </BarAction>
      </PageHead>

      {one ? (
        <p className={ui.hint}>
          Siin on üks kaart. <Link href="/admin/gift-cards">Näita kõiki kaarte</Link>
        </p>
      ) : rows.length || q ? (
        <div className={ui.toolbar}>
          <ServerSearch label="Otsi koodi, nime või e-posti järgi" placeholder="Kood, nimi või e-post" value={q} />
        </div>
      ) : null}

      {rows.length ? (
        <RowList
          id="gift-cards"
          cols={COLS}
          colsMid={COLS_MID}
          head={
            <>
              <span>Kaart</span>
              <span className={ui.num}>Summa</span>
              <span className={ui.num}>Alles</span>
              <span>Olek</span>
              <span>Kehtib kuni</span>
              <span />
            </>
          }
        >
          {rows.map((row) => (
            <CardRow key={row.card.id} {...row} now={now} />
          ))}
        </RowList>
      ) : (
        <Empty>
          {one ? (
            "Seda kinkekaarti ei leitud."
          ) : q ? (
            <>
              Kinkekaarti ei leitud: „{q}“. <Link href="/admin/gift-cards">Tühista otsing</Link>
            </>
          ) : (
            "Kinkekaarte veel pole. Müüdud kaart ilmub siia kohe, „+ Kingi kaart“ teeb kaardi ilma maksmata."
          )}
        </Empty>
      )}
      {more ? <p className={ui.hint}>Siin on {GIFTS_SHOWN} uuemat kaarti. Vanema leiad otsinguga.</p> : null}

      <section className={styles.shop} aria-labelledby="gift-shop">
        <h2 id="gift-shop">Summad poes</h2>
        <p className={ui.hint}>Neid saab ostja valida. Kaart kehtib ühe aasta. Summa salvestub, kui lahkud väljalt.</p>
        <GiftAmounts enabled={shop.enabled} amounts={shop.amounts.map((c) => String(c / 100).replace(".", ","))} max={GIFT_AMOUNTS_MAX} />
      </section>
    </>
  );
}

type Row = Awaited<ReturnType<typeof listGiftCards>>["rows"][number];

function CardRow({ card, order, uses, letterLost, now }: Row & { now: Date }) {
  const state = giftState(card, now);
  const orderHref = (o: { id: string; reference: string }) => `${withParams("/admin/orders", { q: o.reference })}#tellimus-${o.id}`;
  return (
    <RowDetail
      id={`kinkekaart-${card.id}`}
      label={`Kinkekaart ${card.code}`}
      sheet
      summary={
        <>
          <span data-main className={`${ui.rowMain} ${ui.mono}`}>
            {card.code}
            <span className={`${ui.rowSub} ${ui.clip}`}>{order ? `${card.senderName} ostis` : "Kingitud haldusest"}</span>
          </span>
          <span data-detail className={ui.num}>
            {formatPriceShort(card.amountCents, "et")}
          </span>
          <span data-detail className={ui.num} data-label="alles">
            {euro(card.balanceCents)}
          </span>
          <span data-tag>
            <Badge tone={TONE[state]}>{GIFT_STATE_LABEL[state]}</Badge>
          </span>
          <span data-detail className={ui.nowrap}>
            <span className={ui.phoneOnly}>kuni </span>
            {fmtDate(card.expiresAt)}
          </span>
        </>
      }
    >
      <div className={ui.rowFacts}>
        <dl className={ui.dl}>
          <dt>Kellelt</dt>
          <dd>{card.senderName}</dd>
          <dt>Sõnum</dt>
          <dd style={{ whiteSpace: "pre-line" }}>{card.message ?? "–"}</dd>
          <dt>Kiri saajale</dt>
          <dd>{letterLine(card, letterLost, now)}</dd>
        </dl>
        <dl className={ui.dl}>
          <dt>Tellimus</dt>
          <dd>
            {order ? (
              <>
                <Link className={ui.mono} href={orderHref(order)}>
                  {order.reference}
                </Link>
                , {order.email}
                <span className={ui.rowNote}>Kaart lõpeb, kui märgid selle tellimuse tagastatuks.</span>
              </>
            ) : (
              "kingitud haldusest, keegi ei maksnud"
            )}
          </dd>
          <dt>Tehtud</dt>
          <dd>{fmtDateTime(card.createdAt)}</dd>
          <dt>Kehtib kuni</dt>
          <dd>{fmtDate(card.expiresAt)}</dd>
        </dl>
      </div>

      <h3 className={ui.rowHeading}>Kasutatud</h3>
      {uses.length ? (
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <tbody>
              {uses.map((u) => (
                <tr key={u.orderId}>
                  <td className={`${ui.nowrap} ${ui.small}`}>{fmtDateTime(u.at)}</td>
                  <td data-main>
                    <Link className={ui.mono} href={orderHref({ id: u.orderId, reference: u.reference })}>
                      {u.reference}
                    </Link>
                    <span className={ui.rowSub}>{u.email}</span>
                  </td>
                  <td className={ui.num}>
                    {euro(u.amountCents)}
                    {u.returnedAt ? <span className={ui.rowSub}>tagasi kaardil</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={ui.muted}>Selle kaardiga pole veel midagi ostetud.</p>
      )}

      <h3 className={ui.rowHeading}>Paranda</h3>
      <AdminForm autosave action={saveGiftCardAction.bind(null, card.id)}>
        <div className={ui.grid2}>
          <TextInput saveOnBlur name="recipientEmail" type="email" inputMode="email" label="Saaja e-post" required maxLength={254} defaultValue={card.recipientEmail} hint={
              card.sentAt && card.balanceCents === card.amountCents
                ? "Kui aadressis oli viga: paranda see ja saada kiri uuesti. Kaart saab siis uue koodi ja vana enam ei tööta, ka ostja kirjas olev."
                : "Kui aadressis oli viga: paranda see ja saada kiri uuesti."
            } />
          <TextInput name="note" label="Märkus endale" maxLength={300} defaultValue={card.note} hint="Näed ainult sina." />
        </div>
      </AdminForm>

      <div className={ui.rowActions}>
        <CopyButton value={card.code} label="Kopeeri kood" />
        <ActionButton
          action={resendGiftCardAction.bind(null, card.id)}
          variant="ghost"
          disabled={state === "void" || state === "expired"}
          confirm="Saata kiri saajale?"
          confirmBody={`Kiri koos koodiga läheb kohe aadressile ${card.recipientEmail}.`}
          confirmLabel="Saada"
        >
          {card.sentAt ? "Saada kiri uuesti" : "Saada kiri kohe"}
        </ActionButton>
        {order ? null : (
          <ActionButton
            action={stopGiftCardAction.bind(null, card.id)}
            variant="danger"
            disabled={state !== "live"}
            confirm={`Tühistada kaart ${card.code}?`}
            confirmBody="Sellega ei saa enam maksta. Seda ei saa tagasi võtta. Juba tehtud ostud jäävad alles."
            confirmLabel="Tühista kaart"
          >
            Tühista kaart
          </ActionButton>
        )}
      </div>
    </RowDetail>
  );
}
