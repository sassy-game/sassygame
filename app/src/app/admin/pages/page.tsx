import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDateTime } from "@/domain/admin/form";
import { listPages, PAGE_KEYS, PAGE_LABEL } from "@/domain/admin/pages";
import { Badge, Langs, PageHead, ui } from "@/components/admin/ui";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Lehed" };

export default async function PagesPage() {
  if (!(await adminPage("/admin/pages"))) return null;
  const pages = new Map((await listPages(getDb())).map((p) => [p.key, p]));
  return (
    <>
      <PageHead title="Lehed" />
      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead>
            <tr>
              <th>Leht</th>
              <th>Võti</th>
              <th className={ui.num}>Versioon</th>
              <th>Muudetud</th>
              <th>Keeled</th>
            </tr>
          </thead>
          <tbody>
            {PAGE_KEYS.map((key) => {
              const p = pages.get(key);
              return (
                <tr key={key}>
                  <td>
                    <Link href={`/admin/pages/${key}`} style={{ fontWeight: 600 }}>
                      {PAGE_LABEL[key]}
                    </Link>
                  </td>
                  <td className={ui.mono}>{key}</td>
                  <td className={ui.num}>{p ? p.version : <Badge tone="warn">loomata</Badge>}</td>
                  <td className={ui.nowrap}>{fmtDateTime(p?.updatedAt)}</td>
                  <td>{p ? <Langs values={[p.title, p.body]} /> : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
