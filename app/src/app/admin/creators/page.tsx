import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { creatorLink, listCreators } from "@/domain/admin/creators";
import { CopyText } from "@/components/admin/copy-text";
import { Badge, Empty, PageHead, ui } from "@/components/admin/ui";
import { serverEnv } from "@/server/env";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Loojad" };

export default async function CreatorsPage() {
  if (!(await adminPage("/admin/creators"))) return null;
  const rows = await listCreators(getDb());
  const site = serverEnv().SITE_URL;
  return (
    <>
      <PageHead title="Loojad">
        <Link className="sg-btn sg-btn--ghost" href="/admin/creators/report">
          Müügiaruanne
        </Link>
        <Link className="sg-btn sg-btn--primary" href="/admin/creators/new">
          + Uus looja
        </Link>
      </PageHead>
      <div className={ui.tableWrap}>
        {rows.length ? (
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Nimi</th>
                <th style={{ minWidth: "18rem" }}>Link</th>
                <th className={ui.num}>Vahendustasu</th>
                <th>Koodid</th>
                <th className={ui.num}>Makstud tellimusi</th>
                <th>Olek</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ creator, codes, paidOrders }) => (
                <tr key={creator.id}>
                  <td>
                    <Link href={`/admin/creators/${creator.id}`} style={{ fontWeight: 600 }}>
                      {creator.name}
                    </Link>
                  </td>
                  <td>
                    <CopyText value={creatorLink(site, creator.slug)} />
                  </td>
                  <td className={ui.num}>{creator.commissionPercent}%</td>
                  <td className={ui.mono}>{codes.length ? codes.join(", ") : <span className={ui.faint}>–</span>}</td>
                  <td className={ui.num}>{paidOrders}</td>
                  <td>{creator.active ? <Badge tone="ok">Aktiivne</Badge> : <Badge tone="off">Väljas</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>Loojaid veel pole.</Empty>
        )}
      </div>
    </>
  );
}
