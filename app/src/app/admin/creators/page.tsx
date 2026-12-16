import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { CREATOR_NO_DELETE, creatorLink, listCreators } from "@/domain/admin/creators";
import { creatorSalesReport, type Report } from "@/domain/admin/reports";
import { ActionButton } from "@/components/admin/admin-form";
import { CopyButton, CopyText } from "@/components/admin/copy-text";
import { InlineSwitch } from "@/components/admin/inline-switch";
import { ListSearch } from "@/components/admin/list-search";
import { RowList } from "@/components/admin/lists";
import { NewRowButton } from "@/components/admin/new-row";
import { RowDetail } from "@/components/admin/row-detail";
import { BarAction } from "@/components/admin/shell";
import { Empty, PageHead, ui } from "@/components/admin/ui";
import { serverEnv } from "@/server/env";
import { deleteCreatorAction, setCreatorActiveAction } from "../_actions/sales";
import { adminPage } from "../_lib/guard";
import { CreatorForm } from "./creator-form";
import { NewCreatorRow } from "./new-creator-row";
import { ReportTable } from "./report-table";
import { reportMonth, SalesReport } from "./sales-report";

export const metadata: Metadata = { title: "Loojad" };

// Loojad (docs/design/admin.md 6.9): one list, a row opens in place with the creator's fields and sales by month; the
// sales report for all creators sits under the list. "+ Uus looja" adds a row at the top.

const COLS = "minmax(130px, 1.2fr) minmax(150px, 1.3fr) 96px minmax(90px, 1fr) 84px 92px 40px";
// a middle-sized screen leaves out Koodid (they are in the open row)
const COLS_MID = "minmax(120px, 1.2fr) minmax(140px, 1.3fr) 84px 72px 92px 40px";

/** One creator's rows from the all-months report, with their own total. */
function only(report: Report, creatorId: string): Report {
  const rows = report.rows.filter((r) => r.creatorId === creatorId);
  return {
    rows,
    totals: rows.reduce((t, r) => ({ orders: t.orders + r.orders, revenueCents: t.revenueCents + r.revenueCents, commissionCents: t.commissionCents + r.commissionCents }), {
      orders: 0,
      revenueCents: 0,
      commissionCents: 0,
    }),
  };
}

export default async function CreatorsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/creators"))) return null;
  const sp = await searchParams;
  const { all, month } = reportMonth(sp.month);
  const db = getDb();
  const [rows, everything, report] = await Promise.all([listCreators(db), creatorSalesReport(db), creatorSalesReport(db, { month: all ? null : month })]);
  const site = serverEnv().SITE_URL;

  return (
    <>
      <PageHead title="Loojad" lead="Inimesed, kes soovitavad mängu oma lingi või koodiga. All näed, kui palju igaüks on müünud.">
        <span className={ui.wideOnly}>
          <NewRowButton list="creators">+ Uus looja</NewRowButton>
        </span>
        <BarAction>
          <NewRowButton list="creators" bar="Uus looja" />
        </BarAction>
      </PageHead>

      {rows.length ? (
        <div className={ui.toolbar}>
          <ListSearch listId="creators" label="Otsi nime, lingi või koodi järgi" />
        </div>
      ) : null}

      <RowList
        id="creators"
        cols={COLS}
        colsMid={COLS_MID}
        head={
          <>
            <span>Nimi</span>
            <span>Link</span>
            <span className={ui.num}>Vahendustasu</span>
            <span data-wide>Koodid</span>
            <span className={ui.num}>Makstud</span>
            <span>Link töötab</span>
            <span />
          </>
        }
      >
        <NewCreatorRow />
        {rows.map(({ creator, codes, paidOrders, hasOrders }) => {
          const link = creatorLink(site, creator.slug);
          return (
            <RowDetail
              key={creator.id}
              id={`looja-${creator.id}`}
              label={`Looja ${creator.name}`}
              search={`${creator.name} ${creator.slug} ${codes.join(" ")} ${creator.email ?? ""}`}
              summary={
                <>
                  <span data-main className={ui.rowMain}>
                    {creator.name}
                    {creator.note ? <span className={`${ui.rowSub} ${ui.clip}`}>{creator.note}</span> : null}
                  </span>
                  <span className={ui.linkCell}>
                    <span className={`${ui.mono} ${ui.small} ${ui.clip}`}>/r/{creator.slug}</span>
                    <CopyButton value={link} label="Kopeeri" />
                  </span>
                  <span data-detail className={ui.num}>
                    {creator.commissionPercent}%
                  </span>
                  <span data-wide data-detail={codes.length ? "" : undefined} className={`${ui.mono} ${ui.small}`}>
                    {codes.length ? codes.join(", ") : <span className={ui.faint}>–</span>}
                  </span>
                  <span data-detail className={ui.num} data-label="makstud">
                    {paidOrders}
                  </span>
                  <span data-tag>
                    <InlineSwitch checked={creator.active} label={`${creator.name}: link töötab`} action={setCreatorActiveAction.bind(null, creator.id)} />
                  </span>
                </>
              }
            >
              <div className={ui.linkBlock}>
                <span className={ui.label}>Looja link</span>
                <CopyText value={link} />
                <span className={ui.hint}>Lingi kaudu tulnud ostud ja looja sooduskoodiga ostud lähevad selle looja arvele.</span>
              </div>
              {/* keyed by the switch: after it changes in the row, the form shows it too */}
              <CreatorForm key={String(creator.active)} creator={creator} used={paidOrders > 0} />
              <h3 className={ui.rowHeading}>Müük kuude kaupa</h3>
              <ReportTable report={only(everything, creator.id)} showCreator={false} />
              <div className={ui.rowActions}>
                <span className={ui.hint}>{hasOrders ? CREATOR_NO_DELETE : "Kustutab looja ja tema lingi. Tema koodid jäävad alles ilma loojata."}</span>
                <span style={{ marginLeft: "auto" }}>
                  <ActionButton
                    action={deleteCreatorAction.bind(null, creator.id)}
                    variant="danger"
                    disabled={hasOrders}
                    confirm={`Kustutada looja ${creator.name}?`}
                    confirmBody={`Link /r/${creator.slug} lakkab töötamast.${codes.length ? ` ${codes.length === 1 ? "Kood" : "Koodid"} ${codes.join(", ")} ${codes.length === 1 ? "jääb" : "jäävad"} alles ilma loojata.` : ""} Seda ei saa tagasi võtta.`}
                  >
                    Kustuta looja
                  </ActionButton>
                </span>
              </div>
            </RowDetail>
          );
        })}
        {!rows.length ? <Empty>Loojaid veel pole. „+ Uus looja“ lisab esimese.</Empty> : null}
      </RowList>

      <SalesReport report={report} all={all} month={month} />
    </>
  );
}
