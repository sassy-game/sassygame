import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { codeValueLabel, listCodes } from "@/domain/admin/codes";
import { fmtDate } from "@/domain/admin/form";
import { Badge, Empty, PageHead, ui } from "@/components/admin/ui";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Sooduskoodid" };

function period(startsAt: Date | null, endsAt: Date | null) {
  if (!startsAt && !endsAt) return "alati";
  return `${startsAt ? fmtDate(startsAt) : "…"} – ${endsAt ? fmtDate(endsAt) : "…"}`;
}

export default async function CodesPage() {
  if (!(await adminPage("/admin/codes"))) return null;
  const rows = await listCodes(getDb());
  const now = new Date();
  return (
    <>
      <PageHead title="Sooduskoodid">
        <Link className="sg-btn sg-btn--primary" href="/admin/codes/new">
          + Uus kood
        </Link>
      </PageHead>
      <div className={ui.tableWrap}>
        {rows.length ? (
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Kood</th>
                <th className={ui.num}>Soodustus</th>
                <th>Looja</th>
                <th>Kehtib</th>
                <th className={ui.num}>Kasutusi</th>
                <th>Olek</th>
                <th>Märkus</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ code, creatorName, uses }) => {
                const expired = !!code.endsAt && code.endsAt < now;
                const future = !!code.startsAt && code.startsAt > now;
                const full = code.maxUses !== null && uses >= code.maxUses;
                return (
                  <tr key={code.id}>
                    <td className={ui.mono}>
                      <Link href={`/admin/codes/${code.id}`} style={{ fontWeight: 700 }}>
                        {code.code}
                      </Link>
                    </td>
                    <td className={ui.num}>{codeValueLabel(code)}</td>
                    <td>{creatorName ?? <span className={ui.faint}>–</span>}</td>
                    <td className={ui.nowrap}>{period(code.startsAt, code.endsAt)}</td>
                    <td className={ui.num}>
                      {uses}
                      {code.maxUses !== null ? ` / ${code.maxUses}` : ""}
                    </td>
                    <td>
                      {!code.active ? (
                        <Badge tone="off">Väljas</Badge>
                      ) : expired ? (
                        <Badge tone="off">Aegunud</Badge>
                      ) : full ? (
                        <Badge tone="warn">Täis</Badge>
                      ) : future ? (
                        <Badge tone="info">Tulekul</Badge>
                      ) : (
                        <Badge tone="ok">Kehtib</Badge>
                      )}
                    </td>
                    <td className={`${ui.clip} ${ui.muted}`}>{code.note ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <Empty>Sooduskoode veel pole.</Empty>
        )}
      </div>
    </>
  );
}
