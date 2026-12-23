import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDate, fmtDateTime } from "@/domain/admin/form";
import { listPages, PAGE_KEYS, PAGE_LABEL } from "@/domain/admin/pages";
import { Icon } from "@/components/admin/icons";
import { Badge, Langs, Meters, PageHead, ui } from "@/components/admin/ui";
import { adminPage } from "../_lib/guard";
import { textCoverage } from "../packs/coverage";

export const metadata: Metadata = { title: "Lehed" };

export default async function PagesPage() {
  if (!(await adminPage("/admin/pages"))) return null;
  const pages = new Map((await listPages(getDb())).map((p) => [p.key, p]));
  return (
    <>
      <PageHead title="Lehed" lead="Tingimused ja privaatsus, mida iga ostja näeb. Vajuta lehele, et teksti muuta. „Kellele mäng sobib?“ on osa avalehest: selle nimed, tekstid ja pakid.">
        <Link href="/admin/pages/kellele" className="sg-btn sg-btn--quiet">
          Kellele mäng sobib?
        </Link>
      </PageHead>
      <div className={`${ui.tableWrap} ${ui.wideOnly}`}>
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

      {/* a phone: rows like the packs list (phone-pass 3.12) */}
      <div className={`${ui.rowList} ${ui.phoneOnly}`}>
        {PAGE_KEYS.map((key) => {
          const p = pages.get(key);
          const c = p ? textCoverage([p.title, p.body]) : null;
          const missing = !!c && (c.et < c.total || c.en < c.total || c.ru < c.total);
          return (
            <div key={key} className={ui.rowItem}>
              <div className={ui.rowLine}>
                <span data-main>
                  <Link href={`/admin/pages/${key}`} className={ui.rowLink}>
                    {PAGE_LABEL[key]}
                  </Link>
                  <span className={ui.rowSub}>{p ? `versioon ${p.version}, muudetud ${fmtDate(p.updatedAt)}` : "Lehte pole veel loodud"}</span>
                  {c ? <Meters done={c} total={c.total} unit="pealkiri ja tekst" /> : null}
                </span>
                {!p ? (
                  <span data-tag>
                    <Badge tone="warn">loomata</Badge>
                  </span>
                ) : missing ? (
                  <span data-tag>
                    <Badge tone="warn">tõlge puudu</Badge>
                  </span>
                ) : null}
                <span data-tag className={ui.rowChevron} aria-hidden="true">
                  <Icon name="right" size={18} />
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <p className={`${ui.hint} ${ui.phoneOnly}`} style={{ marginTop: "0.6rem" }}>
        Pärast materiaalset muudatust küsime kasutajatelt uut nõusolekut järgmisel sisselogimisel.
      </p>
    </>
  );
}
