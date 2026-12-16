import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { CODE_STATE_LABEL, CODE_STATES, codeState, codeValueLabel, listCodes, type CodeState } from "@/domain/admin/codes";
import { creatorOptions } from "@/domain/admin/creators";
import { fmtDate } from "@/domain/admin/form";
import { ActionButton } from "@/components/admin/admin-form";
import { CopyButton } from "@/components/admin/copy-text";
import { InlineSwitch } from "@/components/admin/inline-switch";
import { ListSearch } from "@/components/admin/list-search";
import { FilterChips, RowList, withParams } from "@/components/admin/lists";
import { NewRowButton } from "@/components/admin/new-row";
import { RowDetail } from "@/components/admin/row-detail";
import { BarAction } from "@/components/admin/shell";
import { Badge, Empty, PageHead, ui, type Tone } from "@/components/admin/ui";
import { deleteCodeAction, setCodeActiveAction } from "../_actions/sales";
import { adminPage } from "../_lib/guard";
import { CodeForm } from "./code-form";
import { NewCodeRow } from "./new-code-row";

export const metadata: Metadata = { title: "Sooduskoodid" };

// Sooduskoodid (docs/design/admin.md 6.8): one list, a row opens in place with all of the code's fields. "+ Uus kood"
// adds a row at the top: the code exists as soon as its text is valid.

const TONE: Record<CodeState, Tone> = { live: "ok", future: "info", full: "warn", expired: "off", off: "off" };

function period(startsAt: Date | null, endsAt: Date | null) {
  if (!startsAt && !endsAt) return "alati";
  return `${startsAt ? fmtDate(startsAt) : "…"} – ${endsAt ? fmtDate(endsAt) : "…"}`;
}

const COLS = "minmax(120px, 1.2fr) 84px minmax(100px, 1fr) minmax(150px, 1.2fr) 84px 64px 100px 40px";
// a middle-sized screen leaves out Looja and Kehtib (they are in the open row)
const COLS_MID = "minmax(110px, 1.2fr) 84px 84px 64px 100px 40px";

export default async function CodesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/codes"))) return null;
  const sp = await searchParams;
  const status = CODE_STATES.find((s) => s === sp.status) ?? null;
  const db = getDb();
  const [all, creators] = await Promise.all([listCodes(db), creatorOptions(db)]);
  const now = new Date();
  const rows = all.map((r) => ({ ...r, state: codeState(r.code, r.uses, now) }));
  const shown = status ? rows.filter((r) => r.state === status) : rows;
  const count = (s: CodeState) => rows.filter((r) => r.state === s).length;

  return (
    <>
      <PageHead title="Sooduskoodid" lead="Koodid, millega ostja saab poes hinnast alla. Lüliti reas paneb koodi tööle või võtab maha.">
        <span className={ui.wideOnly}>
          <NewRowButton list="codes">+ Uus kood</NewRowButton>
        </span>
        <BarAction>
          <NewRowButton list="codes" bar="Uus kood" />
        </BarAction>
      </PageHead>

      <div className={ui.toolbar}>
        <FilterChips
          label="Olek"
          current={status}
          href={(v) => withParams("/admin/codes", { status: v })}
          chips={[{ value: null, label: "Kõik", count: rows.length }, ...CODE_STATES.map((s) => ({ value: s, label: CODE_STATE_LABEL[s], count: count(s) }))]}
        />
        {rows.length ? <ListSearch listId="codes" label="Otsi koodi, looja või märkuse järgi" clearHref={status ? "/admin/codes" : undefined} /> : null}
      </div>

      <RowList
        id="codes"
        cols={COLS}
        colsMid={COLS_MID}
        head={
          <>
            <span>Kood</span>
            <span className={ui.num}>Soodustus</span>
            <span data-wide>Looja</span>
            <span data-wide>Kehtib</span>
            <span className={ui.num}>Kasutusi</span>
            <span>Aktiivne</span>
            <span>Olek</span>
            <span />
          </>
        }
      >
        <NewCodeRow />
        {shown.map(({ code, creatorName, uses, state }) => (
          <RowDetail
            key={code.id}
            id={`kood-${code.id}`}
            label={`Kood ${code.code}`}
            search={`${code.code} ${creatorName ?? ""} ${code.note ?? ""}`}
            summary={
              <>
                <span data-main className={`${ui.rowMain} ${ui.mono}`}>
                  {code.code}
                  {code.note ? <span className={`${ui.rowSub} ${ui.clip}`}>{code.note}</span> : null}
                </span>
                <span data-detail className={ui.num}>
                  {codeValueLabel(code)}
                </span>
                <span data-wide data-detail={creatorName ? "" : undefined}>{creatorName ?? <span className={ui.faint}>–</span>}</span>
                <span data-wide className={ui.small}>
                  {period(code.startsAt, code.endsAt)}
                </span>
                <span data-detail className={ui.num} data-label="kasutust">
                  {uses}
                  {code.maxUses !== null ? ` / ${code.maxUses}` : ""}
                </span>
                <span>
                  <InlineSwitch checked={code.active} label={`${code.code} aktiivne`} action={setCodeActiveAction.bind(null, code.id)} />
                </span>
                <span data-tag>
                  <Badge tone={TONE[state]}>{CODE_STATE_LABEL[state]}</Badge>
                </span>
              </>
            }
          >
            {/* keyed by the switch: after "Aktiivne" changes in the row, the form shows it too */}
            <CodeForm key={String(code.active)} code={code} creators={creators} />
            <div className={ui.rowActions}>
              <CopyButton value={code.code} label="Kopeeri kood" />
              <span className={ui.hint}>
                Kasutatud {uses} korda{code.maxUses !== null ? ` / ${code.maxUses}` : ""} (makstud tellimused).
              </span>
              <span style={{ marginLeft: "auto" }}>
                <ActionButton
                  action={deleteCodeAction.bind(null, code.id)}
                  variant="danger"
                  confirm={`Kustutada kood ${code.code}?`}
                  confirmBody="Varasemad tellimused jätavad koodi teksti alles."
                >
                  Kustuta kood
                </ActionButton>
              </span>
            </div>
          </RowDetail>
        ))}
        {!shown.length ? (
          <Empty>{status ? `Olekuga „${CODE_STATE_LABEL[status]}“ koode pole.` : "Sooduskoode veel pole. „+ Uus kood“ lisab esimese."}</Empty>
        ) : null}
      </RowList>
    </>
  );
}
