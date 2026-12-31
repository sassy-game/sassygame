import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { dashboard, type Attention } from "@/domain/admin/dashboard";
import { fmtDate, fmtDateTime, TZ, tallinnTime } from "@/domain/admin/form";
import { ActionButton } from "@/components/admin/admin-form";
import { Disclosure } from "@/components/admin/disclosure";
import { Icon } from "@/components/admin/icons";
import { NewPackButton } from "@/components/admin/kind-picker";
import { withParams } from "@/components/admin/lists";
import { Empty, euro, OrderBadge, PageHead, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { mailBudget, mailsToday } from "@/server/mail";
import { createDraftPostAction } from "./_actions/content";
import { adminPage } from "./_lib/guard";
import { orderName } from "./_lib/order-name";

// the layout's title template reaches only the pages below it, not this one next to it
export const metadata: Metadata = { title: { absolute: "Ülevaade · Haldus · SASSYGAME" } };

// Ülevaade (docs/design/admin.md 6.1): today's date and the three things made most often; four figures; what needs
// attention, each with the one button that goes there; the latest orders; what was edited last; 14 days of sales.
// On a phone (phone-pass 3.4): what needs attention first, then the money in one strip, three "new" tiles and the
// latest orders.

const MONTHS = ["jaanuar", "veebruar", "märts", "aprill", "mai", "juuni", "juuli", "august", "september", "oktoober", "november", "detsember"];
const TODAY = new Intl.DateTimeFormat("et-EE", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const SHORT_DAY = new Intl.DateTimeFormat("et-EE", { timeZone: TZ, day: "numeric", month: "short" });
const ATTENTION_SHOWN = 8;
/** This much of the day's letters gone: the last ones are for sign-in codes and purchases, and those must not run out. */
const LETTERS_NEAR = 0.8;

const orders = (n: number) => `${n} ${n === 1 ? "tellimus" : "tellimust"}`;
const noon = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return tallinnTime(y, m, d, 12);
};

export default async function AdminHome() {
  if (!(await adminPage())) return null;
  const [d, letters] = await Promise.all([dashboard(getDb()), mailsToday(getDb())]);
  const { cap } = mailBudget();
  const nearCap = letters >= cap * LETTERS_NEAR;
  const monthName = MONTHS[Number(d.month.slice(5)) - 1];

  return (
    <>
      <PageHead title="Ülevaade">
        <span className={`${ui.headFacts} ${ui.wideOnly}`}>{TODAY.format(new Date())}</span>
        <Link className={`sg-btn sg-btn--ghost ${ui.wideOnly}`} href="/admin/codes#uus">
          + Uus sooduskood
        </Link>
        <span className={ui.wideOnly}>
          <ActionButton action={createDraftPostAction} variant="ghost">
            + Uus artikkel
          </ActionButton>
        </span>
        <span className={ui.wideOnly}>
          <NewPackButton />
        </span>
      </PageHead>

      <div className={`${ui.stats} ${ui.wideOnly}`}>
        <Link href="/admin/orders?status=paid" className={ui.stat}>
          <span>Müük täna</span>
          <strong>{euro(d.today.cents)}</strong>
          <small>{orders(d.today.orders)}</small>
        </Link>
        <Link href="/admin/orders?status=paid" className={ui.stat}>
          <span>Müük ({monthName})</span>
          <strong>{euro(d.monthSales.cents)}</strong>
          <small>{orders(d.monthSales.orders)}</small>
        </Link>
        <Link href="/admin/users" className={ui.stat}>
          <span>Kasutajaid</span>
          <strong>{d.users.total}</strong>
          <small>+{d.users.week} viimase 7 päevaga</small>
        </Link>
        <Link href="/admin/packs?status=published" className={ui.stat}>
          <span>Avaldatud pakke</span>
          <strong>{d.packs.published}</strong>
          <small>{d.packs.drafts ? `${d.packs.drafts} ${d.packs.drafts === 1 ? "mustand ootab" : "mustandit ootavad"}` : "mustandeid pole"}</small>
        </Link>
      </div>

      <div className={ui.homeGrid}>
        <div>
          <section className={ui.section}>
            <div className={ui.sectionHead}>
              <h2>Vajab tähelepanu</h2>
            </div>
            {d.attention.length || nearCap ? (
              <ul className={ui.todo}>
                {nearCap ? (
                  <li>
                    <span>
                      Täna on läinud juba {letters} kirja, päevas saab saata {cap}
                      <small>Kui piir täis saab, ei jõua sisselogimise koodid kohale. Kui see kordub, anna Dimile teada.</small>
                    </span>
                    <Link className="sg-btn sg-btn--ghost" href="/admin/mails">
                      Vaata
                    </Link>
                  </li>
                ) : null}
                {d.attention.slice(0, ATTENTION_SHOWN).map((a) => (
                  <AttentionItem key={attentionKey(a)} item={a} />
                ))}
              </ul>
            ) : (
              <p className={ui.todoDone}>Kõik on korras: tõlked olemas, mustandeid, ootel tellimusi ega taganemisi pole.</p>
            )}
            {d.attention.length > ATTENTION_SHOWN ? (
              <Disclosure summary={`Näita veel ${d.attention.length - ATTENTION_SHOWN}`} className={ui.todoMore}>
                <ul className={ui.todo}>
                  {d.attention.slice(ATTENTION_SHOWN).map((a) => (
                    <AttentionItem key={attentionKey(a)} item={a} />
                  ))}
                </ul>
              </Disclosure>
            ) : null}
          </section>

          {/* a phone: the money in one strip and the three "new" tiles, between the work and the latest orders */}
          <section className={`${ui.money} ${ui.phoneOnly}`} aria-label="Müük">
            <Link href="/admin/orders?status=paid">
              <span>Täna</span>
              <strong>{euro(d.today.cents)}</strong>
              <small>{orders(d.today.orders)}</small>
            </Link>
            <Link href="/admin/orders?status=paid">
              <span>{monthName[0].toUpperCase() + monthName.slice(1)}</span>
              <strong>{euro(d.monthSales.cents)}</strong>
              <small>{orders(d.monthSales.orders)}</small>
            </Link>
            <p>
              {d.users.total} {d.users.total === 1 ? "kasutaja" : "kasutajat"}, {d.packs.published} avaldatud {d.packs.published === 1 ? "pakk" : "pakki"},{" "}
              {d.packs.drafts} {d.packs.drafts === 1 ? "mustand" : "mustandit"}
            </p>
          </section>
          <nav className={`${ui.quickTiles} ${ui.phoneOnly}`} aria-label="Lisa uus">
            <NewPackButton look="tile" />
            <ActionButton action={createDraftPostAction} variant="tile">
              <Icon name="doc" size={20} />
              Uus artikkel
            </ActionButton>
            <Link className={ui.quickTile} href="/admin/codes#uus">
              <Icon name="tag" size={20} />
              Uus kood
            </Link>
          </nav>

          <section className={ui.section}>
            <div className={ui.sectionHead}>
              <h2>Viimased tellimused</h2>
              <Link href="/admin/orders">Kõik tellimused</Link>
            </div>
            <div className={ui.tableWrap}>
              {d.latest.length ? (
                <table className={ui.table}>
                  <tbody>
                    {d.latest.map(({ order, packTitle }) => (
                      <tr key={order.id}>
                        <td data-main style={{ maxWidth: "14rem" }}>
                          <Link href={`/admin/orders?q=${encodeURIComponent(order.reference)}#tellimus-${order.id}`} style={{ overflowWrap: "anywhere" }}>
                            {order.email}
                          </Link>
                          <span className={ui.rowSub}>
                            {fmtDateTime(order.createdAt)} · {orderName(order.kind, packTitle)}
                          </span>
                        </td>
                        <td className={ui.num}>{euro(order.amountCents)}</td>
                        <td>
                          <OrderBadge status={order.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>Tellimusi veel pole. Esimene ost ilmub siia kohe.</Empty>
              )}
            </div>
          </section>
        </div>

        <div>
          {d.recent.length ? (
            <section className={ui.section}>
              <div className={ui.sectionHead}>
                <h2>Viimati muudetud</h2>
              </div>
              <ul className={ui.recent}>
                {d.recent.map((r) => (
                  <li key={r.href}>
                    <Link href={r.href}>
                      <span>
                        <b>{r.title}</b>
                        <small style={{ display: "block" }}>{r.kind === "pack" ? "Pakk" : r.kind === "post" ? "Artikkel" : "Õiguslik leht"}</small>
                      </span>
                      <small>{fmtDateTime(r.updatedAt)}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className={ui.section}>
            <div className={ui.sectionHead}>
              <h2>Müük, viimased 14 päeva</h2>
            </div>
            <SalesBars days={d.days} />
          </section>
        </div>
      </div>
    </>
  );
}

function attentionKey(a: Attention) {
  if (a.kind === "translations" || a.kind === "draft") return `${a.kind}-${a.packId}`;
  if (a.kind === "page") return `page-${a.key}`;
  if (a.kind === "letter") return `letter-${a.id}`;
  if (a.kind === "unopened") return `unopened-${a.reference}`;
  if (a.kind === "twice") return `twice-${a.references.join()}`;
  return a.kind;
}

function AttentionItem({ item: a }: { item: Attention }) {
  const go = (href: string, label: string) => (
    <Link className="sg-btn sg-btn--ghost" href={href}>
      {label}
    </Link>
  );
  if (a.kind === "withdrawals")
    return (
      <li>
        <span>
          {a.count === 1 ? "1 ostja taganeb ostust" : `${a.count} ostjat taganeb ostust`}
          <small>{a.due ? `Raha peab olema tagasi hiljemalt ${fmtDate(a.due)}.` : "Vaata avaldus üle ja vasta ostjale."}</small>
        </span>
        {go("/admin/withdrawals", "Vaata")}
      </li>
    );
  if (a.kind === "unopened")
    return (
      <li>
        <span>
          Tellimus {a.reference} on makstud, aga pakki ei avatud
          <small>Kinkekaardi raha oli vahepeal kulunud. Anna pakk käsitsi või tagasta raha.</small>
        </span>
        {go(withParams("/admin/orders", { q: a.reference }), "Vaata")}
      </li>
    );
  if (a.kind === "twice")
    return (
      <li>
        <span>
          Sama pakk on makstud {a.references.length === 2 ? "kaks" : a.references.length} korda
          <small>Tellimused {a.references.join(", ")}. Tagasta üks, pakk jääb alles.</small>
        </span>
        {go(withParams("/admin/orders", { q: a.references[a.references.length - 1] }), "Vaata")}
      </li>
    );
  if (a.kind === "letter")
    return (
      <li>
        <span>
          {a.what === "card" ? "Kinkekaardi kiri" : `Kingituse kiri (${a.reference})`} ei läinud teele
          <small>Kontrolli saaja aadressi ja saada kiri uuesti.</small>
        </span>
        {a.what === "card" ? go(`/admin/gift-cards?card=${a.id}#kinkekaart-${a.id}`, "Vaata") : go(withParams("/admin/orders", { q: a.reference }), "Vaata")}
      </li>
    );
  if (a.kind === "confirmations")
    return (
      <li>
        <span>
          {a.count === 1 ? "1 taganemise kinnituskiri" : `${a.count} taganemise kinnituskirja`} ei läinud teele
          <small>Kirjuta ostjale ise, et avaldus on käes. Anna Dimile teada, et kirjad ei lähe.</small>
        </span>
        {go("/admin/withdrawals?view=all", "Vaata")}
      </li>
    );
  if (a.kind === "buyerLetters")
    return (
      <li>
        <span>
          {a.references.length === 1 ? `Ostukiri (${a.references[0]})` : `${a.references.length} ostukirja`} ei läinud teele
          <small>Ost ise on ostja kontol olemas. Anna Dimile teada, et kirjad ei lähe.</small>
        </span>
        {go(a.references.length === 1 ? withParams("/admin/orders", { q: a.references[0] }) : "/admin/mails", "Vaata")}
      </li>
    );
  if (a.kind === "translations")
    return (
      <li>
        <span>
          „{pick(a.title, "et") || "Nimetu pakk"}“
          <small>
            Avaldatud pakk: {a.count} kaardil puudub tõlge
          </small>
        </span>
        {go(`/admin/packs/${a.packId}#kaart-${a.cardId}`, "Ava kaart")}
      </li>
    );
  if (a.kind === "draft")
    return (
      <li>
        <span>
          „{pick(a.title, "et") || "Nimetu pakk"}“<small>Mustand, muudetud {fmtDateTime(a.updatedAt)}</small>
        </span>
        {go(`/admin/packs/${a.packId}`, "Jätka")}
      </li>
    );
  if (a.kind === "stuck")
    return (
      <li>
        <span>
          {a.count === 1 ? "1 tellimus on" : `${a.count} tellimust on`} üle tunni ootel
          <small>Ava tellimus ja vajuta „Kontrolli makset“.</small>
        </span>
        {go("/admin/orders?status=pending", "Vaata")}
      </li>
    );
  return (
    <li>
      <span>
        {a.label}
        <small>Puudub: {a.missing}</small>
      </span>
      {go(`/admin/pages/${a.key}`, "Ava")}
    </li>
  );
}

/** One series, euros per day: bars from one baseline, the value on hover or focus, the total and best day in words. */
function SalesBars({ days }: { days: { day: string; cents: number; orders: number }[] }) {
  const max = Math.max(...days.map((x) => x.cents));
  const total = days.reduce((s, x) => s + x.cents, 0);
  const count = days.reduce((s, x) => s + x.orders, 0);
  const best = days.reduce((b, x) => (x.cents > b.cents ? x : b), days[0]);
  return (
    <div className={ui.sales}>
      <p className={ui.salesSay}>
        {total ? (
          <>
            Kokku <b>{euro(total)}</b>, {orders(count)}. Parim päev oli {SHORT_DAY.format(noon(best.day))}: <b>{euro(best.cents)}</b>.
          </>
        ) : (
          "Viimase 14 päeva jooksul makstud tellimusi pole."
        )}
      </p>
      {/* no sales yet: the sentence alone, not an empty chart */}
      {total ? <SalesChart days={days} max={max} /> : null}
    </div>
  );
}

function SalesChart({ days, max }: { days: { day: string; cents: number; orders: number }[]; max: number }) {
  return (
    <>
      <div className={ui.bars} role="list" aria-label="Müük päevade kaupa">
        {days.map((x) => {
          const label = SHORT_DAY.format(noon(x.day));
          const h = max ? Math.max(x.cents ? 2 : 0, Math.round((x.cents / max) * 100)) : 0;
          return (
            <div key={x.day} className={ui.dayBar} role="listitem" tabIndex={0} aria-label={`${label}: ${euro(x.cents)}, ${orders(x.orders)}`}>
              <i style={{ height: `${h}%` }} />
              <span aria-hidden="true">
                <b>{euro(x.cents)}</b>
                {label} · {orders(x.orders)}
              </span>
            </div>
          );
        })}
      </div>
      <div className={ui.barDays} aria-hidden="true">
        {days.map((x) => (
          <span key={x.day}>{Number(x.day.slice(8))}</span>
        ))}
      </div>
      <details className={ui.details} style={{ marginTop: "0.75rem" }}>
        <summary>Näita tabelina</summary>
        <table className={ui.table}>
          <thead>
            <tr>
              <th>Päev</th>
              <th className={ui.num}>Tellimusi</th>
              <th className={ui.num}>Müük</th>
            </tr>
          </thead>
          <tbody>
            {days.map((x) => (
              <tr key={x.day}>
                <td>{SHORT_DAY.format(noon(x.day))}</td>
                <td className={ui.num}>{x.orders}</td>
                <td className={ui.num}>{euro(x.cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
